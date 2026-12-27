#include <QDir>
#include <QFile>
#include <QJsonDocument>
#include <QJsonObject>
#include <QLocalServer>
#include <QLocalSocket>
#include <QQmlApplicationEngine>
#include <QQmlContext>
#include <QQuickItem>
#include <QQuickStyle>
#include <QQuickWindow>
#include <QRegularExpression>
#include <QTemporaryDir>
#include <QtTest>

#include "backend.h"
#include "theme.h"
#include "translator.h"

namespace {

bool write(const QString &path, const QByteArray &contents) {
    QFile file(path);
    return file.open(QIODevice::WriteOnly) && file.write(contents) == contents.size();
}

int lines(const QString &path) {
    QFile file(path);
    return file.open(QIODevice::ReadOnly) ? file.readAll().count('\n') : 0;
}

// The window's item with this objectName. What a Repeater, ListView or Loader
// makes isn't a QObject child of the window, so findChild never finds it; walk
// the items instead. Popups aren't items: find those with findChild.
QQuickItem *item(QQuickItem *from, const QString &name) {
    for (auto *child : from->childItems()) {
        if (child->objectName() == name)
            return child;
        if (auto *found = item(child, name))
            return found;
    }
    return nullptr;
}

// A hyprctl that answers with response.json beside it and counts its calls.
QString fakeHyprctl(const QString &directory) {
    const QString command = directory + "/hyprctl";
    write(command, "#!/bin/bash\necho >> '" + directory.toUtf8() + "/calls'\ncat '" + directory.toUtf8()
                       + "/response.json'\n");
    QFile::setPermissions(command, QFile::ReadOwner | QFile::WriteOwner | QFile::ExeOwner);
    return command;
}

QJsonObject readCatalog(const QString &path) {
    QFile file(path);
    return file.open(QIODevice::ReadOnly) ? QJsonDocument::fromJson(file.readAll()).object() : QJsonObject();
}

// The placeholders in a text, sorted: %1 to %99, and the count (%n, %Ln).
QStringList placeholders(const QString &text) {
    static const QRegularExpression placeholder("%L?(?:[1-9][0-9]?|n)");
    QStringList found;
    for (auto it = placeholder.globalMatch(text); it.hasNext();)
        found << it.next().captured();
    found.sort();
    return found;
}

// Every text the sources hand to qsTr() or tr(), and whether a call passes it
// a count. It walks the code a token at a time, so a string never hides a
// comment or the other way round, C++'s adjacent literals join, and QML's
// single quotes count. A text that isn't a literal can't be in a catalog.
QMap<QString, bool> translatables(const QString &folder, QStringList *problems) {
    QMap<QString, bool> found;
    for (const QFileInfo &info : QDir(folder).entryInfoList({"*.qml", "*.js", "*.cpp", "*.h"}, QDir::Files)) {
        QFile file(info.filePath());
        if (!file.open(QIODevice::ReadOnly))
            continue;
        const QString code = QString::fromUtf8(file.readAll());
        qsizetype i = 0;
        auto literal = [&](QString *text) {
            const QChar quote = code[i++];
            for (; i < code.size() && code[i] != quote; ++i) {
                if (code[i] == '\\' && i + 1 < code.size()) {
                    const QChar escaped = code[++i];
                    const int digits = escaped == 'u' ? 4 : escaped == 'x' ? 2 : 0;
                    bool hex = false;
                    const ushort unit = code.mid(i + 1, digits).toUShort(&hex, 16);
                    if (digits && hex) {
                        *text += QChar(unit);
                        i += digits;
                    } else {
                        *text += escaped == 'n' ? QChar('\n') : escaped == 't' ? QChar('\t') : escaped;
                    }
                } else {
                    *text += code[i];
                }
            }
            ++i;
        };
        auto skipSpace = [&] {
            while (i < code.size() && code[i].isSpace())
                ++i;
        };
        while (i < code.size()) {
            const QChar c = code[i];
            if (code.mid(i, 2) == "//") {
                i = code.indexOf('\n', i);
                if (i < 0)
                    break;
            } else if (code.mid(i, 2) == "/*") {
                i = code.indexOf("*/", i + 2);
                if (i < 0)
                    break;
                i += 2;
            } else if (c == '"' || c == '\'') {
                QString skipped;
                literal(&skipped);
            } else if (c.isLetter() || c == '_') {
                const qsizetype start = i;
                while (i < code.size() && (code[i].isLetterOrNumber() || code[i] == '_'))
                    ++i;
                const QString word = code.mid(start, i - start);
                skipSpace();
                if ((word != "qsTr" && word != "tr") || i >= code.size() || code[i] != '(')
                    continue;
                ++i;
                skipSpace();
                if (i >= code.size() || (code[i] != '"' && code[i] != '\'')) {
                    *problems << info.fileName() + ": not a literal: " + code.mid(start, 40);
                    continue;
                }
                QString text;
                do {
                    literal(&text);
                    skipSpace();
                } while (i < code.size() && code[i] == '"');
                // The arguments after the text, to the call's closing parenthesis.
                int depth = 0, commas = 0;
                while (i < code.size()) {
                    const QChar d = code[i];
                    if (d == '"' || d == '\'') {
                        QString skipped;
                        literal(&skipped);
                        continue;
                    }
                    if (d == '(' || d == '[' || d == '{')
                        ++depth;
                    else if ((d == ')' || d == ']' || d == '}') && depth-- == 0)
                        break;
                    else if (d == ',' && depth == 0)
                        ++commas;
                    ++i;
                }
                found[text] = found.value(text) || commas >= 2;
            } else {
                ++i;
            }
        }
    }
    return found;
}

} // namespace

class OmaChipTests : public QObject {
    Q_OBJECT

private slots:
    void initTestCase() { QQuickStyle::setStyle("Material"); }

    void effects() {
        Audio audio;
        std::array<float,9600> buffer{};
        for (int i=1;i<Audio::Count;++i) {
            audio.trigger(Audio::Cue(i));
            audio.render(buffer);
            QVERIFY(*std::max_element(buffer.begin(),buffer.end())>.01f);
            audio.enableEffects(false);
            audio.render(buffer);
            QVERIFY(std::all_of(buffer.begin(),buffer.end(),[](float v){return v==0;}));
            audio.enableEffects(true);
        }
    }

    void soundtrack() {
        QSet<QByteArray> intros;
        for(int level=0;level<Score::count();++level) {
            Score score;
            score.start(level);
            std::array<float,48000> intro{};
            double energy=0;
            float peak=0;
            for(int i=0;i<score.loopFrames();++i) {
                float s=score.next();
                if(i<int(intro.size())) intro[i]=s;
                energy+=s*s;
                peak=qMax(peak,qAbs(s));
            }
            QVERIFY(energy/score.loopFrames()>.0001);
            QVERIFY(peak<.4f);
            for(float sample : intro) QCOMPARE(score.next(),sample);
            intros.insert(QByteArray(reinterpret_cast<const char*>(intro.data()),sizeof(intro)));
        }
        QCOMPARE(Score::count(),30);
        QCOMPARE(intros.size(),30);
    }

    void independentChannels() {
        Audio audio;
        audio.select(5);
        audio.playMusic(true);
        audio.enableEffects(false);
        std::array<float,9600> buffer{};
        audio.render(buffer);
        QVERIFY(*std::max_element(buffer.begin(),buffer.end())>.01f);
        audio.playMusic(false);
        audio.render(buffer);
        audio.trigger(Audio::Key);
        audio.render(buffer);
        QVERIFY(std::all_of(buffer.begin(),buffer.end(),[](float v){return v==0;}));
        audio.enableEffects(true);
        audio.trigger(Audio::Key);
        audio.render(buffer);
        QVERIFY(*std::max_element(buffer.begin(),buffer.end())>.01f);
    }

    void audioDevice() {
        if (!qEnvironmentVariableIsSet("OMACHIP_TEST_DEVICE")) QSKIP("Requires an audio device");
        QTemporaryDir dir;
        Backend backend(dir.filePath("progress"));
        backend.openAudio();
        QTRY_VERIFY_WITH_TIMEOUT(backend.audioStarted(),10000);
        QVERIFY(backend.audioError().isEmpty());
    }

    void campaign() {
        QTemporaryDir dir;
        const auto path = dir.filePath("progress");
        Backend backend(path);
        QFile solutions(QFINDTESTDATA("solutions.txt"));
        QVERIFY(solutions.open(QIODevice::ReadOnly));
        const auto routes=QString::fromUtf8(solutions.readAll()).trimmed().split('\n');
        QCOMPARE(routes.size(),backend.game()["names"].toStringList().size());
        backend.load(9);
        QCOMPARE(backend.game()["level"].toInt(),0);
        for (int i=0;i<routes.size();++i) {
            backend.load(i);
            for (auto key : routes[i]) {
                if (key!='.') backend.step(QString(".URDL").indexOf(key));
                backend.step(0);
            }
            QCOMPARE(backend.game()["status"].toInt(),1);
            QCOMPARE(Backend(path).game()["cleared"].toInt(),i+1);
        }
    }

    void challenges() {
        QTemporaryDir dir;
        const auto path=dir.filePath("progress");
        QVERIFY(write(path,"20"));
        Backend backend(path);
        QCOMPARE(backend.game()["level"].toInt(),20);
        QFile solutions(QFINDTESTDATA("challenges.txt"));
        QVERIFY(solutions.open(QIODevice::ReadOnly));
        int seed=0;
        while (!solutions.atEnd()) {
            const auto route=solutions.readLine().trimmed();
            backend.challenge(++seed);
            QCOMPARE(backend.game()["seed"].toInt(),seed);
            QCOMPARE(backend.game()["par"].toInt(),route.size());
            for (auto key : route) {
                if (key!='.') backend.step(QByteArray(".URDL").indexOf(key));
                backend.step(0);
            }
            QCOMPARE(backend.game()["status"].toInt(),1);
            QCOMPARE(backend.game()["cleared"].toInt(),20);
        }
        QCOMPARE(seed,256);
        backend.load(21);
        QCOMPARE(backend.game()["seed"].toInt(),256);
        backend.load(20);
        QCOMPARE(backend.game()["seed"].toInt(),0);
        backend.saveRecords({{"stage",7}});
        Backend saved(path);
        QCOMPARE(saved.records()["stage"].toInt(),7);
        QCOMPARE(saved.game()["cleared"].toInt(),20);
    }

    void endless() {
        QTemporaryDir dir;
        Backend backend(dir.filePath("progress"));
        QFile source(":/Endless.js");
        QVERIFY(source.open(QIODevice::ReadOnly));
        QJSEngine js;
        auto build=js.evaluate(QString::fromUtf8(source.readAll())+"\nEndless.build");
        QVERIFY2(build.isCallable(),qPrintable(build.toString()));
        QSet<QString> maps;
        for (int difficulty=1;difficulty<=5;difficulty++) {
            for (quint32 seed=1;seed<=50;seed++) {
                auto result=build.call({seed,difficulty});
                QVERIFY2(!result.isError(),qPrintable(result.toString()));
                const auto room=result.toVariant().toMap();
                QVERIFY(backend.generated(seed,room));
                QCOMPARE(backend.game()["remaining"].toInt(),difficulty+1);
                QCOMPARE(backend.game()["status"].toInt(),0);
                maps.insert(backend.game()["terrain"].toString());
            }
        }
        QCOMPARE(maps.size(),250);
        auto room=build.call({0xffffffffu,5}).toVariant().toMap();
        QCOMPARE(room["track"].toInt(),21);
        QCOMPARE(room["par"].toInt(),116);
        QVERIFY(backend.generated(0xffffffffu,room));
        QCOMPARE(backend.game()["seed"].toUInt(),0xffffffffu);
        const auto before=backend.game();
        room["route"]="L";
        QVERIFY(!backend.generated(2,room));
        QCOMPARE(backend.game(),before);
        QCOMPARE(backend.game()["cleared"].toInt(),0);
    }

    void themeFallsBack() {
        QTemporaryDir dir;
        Theme theme(dir.path());
        QCOMPARE(theme.accent(), QColor("#FFD60A"));
        QCOMPARE(theme.accentForeground(), QColor("black"));
        QVERIFY(!theme.light());
        QCOMPARE(theme.radius(), 0);
    }

    void themeReadsThePalette() {
        QTemporaryDir dir;
        QVERIFY(QDir(dir.path()).mkpath("theme"));
        QVERIFY(write(dir.path() + "/theme/colors.toml", "mode = \"light\"\n"
                                                         "theme_type = \"dark\"\n"
                                                         "accent = \"#112233\"\n"
                                                         "bg = #fafafa # paper\n"
                                                         "foreground = '#202020'\n"
                                                         "color1 = \"#aa0000\"\n"));

        Theme theme(dir.path());
        QCOMPARE(theme.accent(), QColor("#112233"));
        QCOMPARE(theme.accentForeground(), QColor("white"));
        QCOMPARE(theme.background(), QColor("#fafafa"));
        QCOMPARE(theme.foreground(), QColor("#202020"));
        QCOMPARE(theme.colors().value("red").value<QColor>(), QColor("#aa0000"));
        QVERIFY(theme.light());
    }

    void themeAsksHyprlandAgainOnlyWhenItReloads() {
        // The fake Hyprland lives outside the theme directory, whose changes
        // the Theme also follows.
        QTemporaryDir dir, hypr;
        const QString command = fakeHyprctl(hypr.path());
        QVERIFY(write(hypr.filePath("response.json"), "{\"int\":4}"));
        QLocalServer events;
        QVERIFY(events.listen(hypr.filePath("events.sock")));

        // Once on start, and once more when the event socket connects.
        Theme theme(dir.path(), nullptr, command, events.fullServerName());
        QTRY_VERIFY(events.hasPendingConnections());
        QLocalSocket *hyprland = events.nextPendingConnection();
        QTRY_COMPARE(lines(hypr.filePath("calls")), 2);
        QTRY_COMPARE(theme.radius(), 4);

        QVERIFY(write(hypr.filePath("response.json"), "{\"int\":10}"));
        QTest::qWait(300);
        QCOMPARE(lines(hypr.filePath("calls")), 2);
        // Events arrive in pieces; only a whole configreloaded line counts.
        hyprland->write("activewindow>>kitty,~\nconfigrel");
        hyprland->flush();
        QTest::qWait(100);
        QCOMPARE(lines(hypr.filePath("calls")), 2);
        hyprland->write("oaded>>\n");
        QTRY_COMPARE(theme.radius(), 10);
        QCOMPARE(lines(hypr.filePath("calls")), 3);
    }

    void themeReachesHyprlandOnceItListens() {
        QTemporaryDir dir, hypr;
        const QString command = fakeHyprctl(hypr.path());
        QVERIFY(write(hypr.filePath("response.json"), "{\"int\":4}"));
        Theme theme(dir.path(), nullptr, command, hypr.filePath("events.sock"));
        QTRY_COMPARE(theme.radius(), 4);

        QVERIFY(write(hypr.filePath("response.json"), "{\"int\":8}"));
        QLocalServer events;
        QVERIFY(events.listen(hypr.filePath("events.sock")));
        QTRY_VERIFY_WITH_TIMEOUT(events.hasPendingConnections(), 5000);
        QTRY_COMPARE(theme.radius(), 8);
    }

    void translatorFallsBackToEnglish() {
        QTemporaryDir dir;
        Translator translator(dir.path() + "/language", dir.path());
        QCOMPARE(translator.language(), QString("en"));
        QVERIFY(translator.translate("Main", "Save").isNull());
    }

    void translatorFollowsTheLanguageFile() {
        QTemporaryDir dir;
        QVERIFY(write(dir.path() + "/language", "pt-BR\n"));
        QVERIFY(write(dir.path() + "/pt.json", R"({"Save": "Guardar", "Open": "Abrir"})"));
        QVERIFY(write(dir.path() + "/pt-BR.json", R"({"Save": "Salvar"})"));

        Translator translator(dir.path() + "/language", dir.path());
        QCOMPARE(translator.language(), QString("pt-BR"));
        QCOMPARE(translator.translate("Main", "Save"), QString("Salvar"));
        QCOMPARE(translator.translate("Main", "Open"), QString("Abrir"));
        QVERIFY(translator.translate("Main", "Quit").isNull());
    }

    void translatorSeesAFirstPick() {
        // Before the first pick there is no ~/.config/omarchy to watch.
        QTemporaryDir dir;
        QVERIFY(write(dir.path() + "/da.json", R"({"Save": "Gem"})"));
        Translator translator(dir.path() + "/omarchy/language", dir.path());
        QVERIFY(QDir(dir.path()).mkpath("omarchy"));
        QVERIFY(write(dir.path() + "/omarchy/language", "da\n"));
        QTRY_COMPARE(translator.translate("Main", "Save"), QString("Gem"));
    }

    void translatorPicksPluralForms() {
        QTemporaryDir dir;
        QVERIFY(write(dir.path() + "/language", "ru\n"));
        QVERIFY(write(dir.path() + "/en.json", R"({"%n clips": {"one": "%n clip", "other": "%n clips"},
                                                   "%n files": {"one": "%n file", "other": "%n files"}})"));
        QVERIFY(write(dir.path() + "/ru.json", R"({"%n clips": {"one": "%n клип", "few": "%n клипа", "many": "%n клипов", "other": "%n клипа"}})"));

        Translator translator(dir.path() + "/language", dir.path());
        QCOMPARE(translator.translate("Main", "%n clips", nullptr, 21), QString("%n клип"));
        QCOMPARE(translator.translate("Main", "%n clips", nullptr, 22), QString("%n клипа"));
        QCOMPARE(translator.translate("Main", "%n clips", nullptr, 25), QString("%n клипов"));
        // An untranslated counted string falls back to English, with English rules.
        QCOMPARE(translator.translate("Main", "%n files", nullptr, 21), QString("%n files"));
    }

    void englishCatalogListsEveryString() {
        // en.json is what translators work from: every text the sources
        // translate is in it, as itself or, when counted, as its English
        // plural forms, and nothing else is.
        const QString sources = QFileInfo(QFINDTESTDATA("../src/Main.qml")).absolutePath();
        QStringList problems;
        const QMap<QString, bool> used = translatables(sources, &problems);
        const QJsonObject english = readCatalog(sources + "/i18n/en.json");
        for (auto it = used.begin(); it != used.end(); ++it) {
            const QJsonValue value = english.value(it.key());
            if (value.isUndefined())
                problems << "missing from en.json: " + it.key();
            else if (it.value() && (value.toObject().keys() != QStringList{"one", "other"}
                                    || value.toObject().value("other").toString() != it.key()))
                problems << "counted, so needs its one and other forms: " + it.key();
            else if (!it.value() && value.toString() != it.key())
                problems << "should be itself: " + it.key();
        }
        for (const QString &key : english.keys())
            if (!used.contains(key))
                problems << "in en.json but no source translates it: " + key;
        QVERIFY2(problems.isEmpty(), qPrintable(problems.join('\n')));
    }

    void catalogsMatchTheEnglishOne() {
        // A catalog may lack a string (it shows in English meanwhile), but what
        // it has translates something in en.json, with the same placeholders,
        // and a counted string has every form its language uses.
        const QString folder = QFileInfo(QFINDTESTDATA("../src/i18n/en.json")).absolutePath();
        const QJsonObject english = readCatalog(folder + "/en.json");
        QStringList problems;
        for (const QFileInfo &file : QDir(folder).entryInfoList({"*.json"}, QDir::Files)) {
            const QString code = file.completeBaseName();
            const QJsonObject catalog = readCatalog(file.filePath());
            if (catalog.isEmpty())
                problems << code + ": not a JSON object, or empty";
            // Some languages reach a form only at a million ("many" in French).
            QSet<QString> categories{"other", Translator::pluralCategory(code, 1000000)};
            for (long long n = 0; n <= 1000; ++n)
                categories << Translator::pluralCategory(code, n);
            for (auto it = catalog.begin(); it != catalog.end(); ++it) {
                const QString where = code + ": " + it.key() + ": ";
                const QJsonValue source = english.value(it.key());
                if (source.isUndefined()) {
                    problems << where + "not in en.json";
                } else if (source.isString()) {
                    if (!it.value().isString() || it.value().toString().isEmpty())
                        problems << where + "needs a translation";
                    else if (placeholders(it.value().toString()) != placeholders(it.key()))
                        problems << where + "has other placeholders than the English";
                } else {
                    const QJsonObject forms = it.value().toObject();
                    const QStringList wanted = placeholders(source.toObject().value("other").toString());
                    for (const QString &category : categories)
                        if (forms.value(category).toString().isEmpty())
                            problems << where + "needs its " + category + " form";
                    // A form other than "other" may say its number in words.
                    for (auto form = forms.begin(); form != forms.end(); ++form) {
                        const QStringList has = placeholders(form.value().toString());
                        QStringList needed = wanted;
                        if (form.key() != "other")
                            needed.removeIf([&](const QString &p) { return p.endsWith('n') && !has.contains(p); });
                        if (has != needed)
                            problems << where + form.key() + " has other placeholders than the English";
                    }
                }
            }
        }
        QVERIFY2(problems.isEmpty(), qPrintable(problems.join('\n')));
    }

    void windowLoadsAndAnswersTheKeyboard() {
        // A temp language and theme, so the test never depends on the desktop's.
        QTemporaryDir dir;
        Translator translator(dir.path() + "/language");
        QCoreApplication::installTranslator(&translator);
        Theme theme(dir.path());
        Backend backend(dir.filePath("progress"));

        QQmlApplicationEngine engine;
        QStringList warnings;
        connect(&engine, &QQmlEngine::warnings, this, [&](const QList<QQmlError> &errors) {
            for (const auto &error : errors)
                warnings << error.toString();
        });
        engine.rootContext()->setContextProperty("translator", &translator);
        engine.rootContext()->setContextProperty("theme", &theme);
        engine.rootContext()->setContextProperty("backend", &backend);
        engine.load(QUrl("qrc:/Main.qml"));
        QVERIFY(!engine.rootObjects().isEmpty());
        auto *window = qobject_cast<QQuickWindow *>(engine.rootObjects().first());
        QVERIFY(window);
        QVERIFY(QTest::qWaitForWindowExposed(window));
        window->requestActivate();
        QVERIFY(QTest::qWaitForWindowActive(window));

        QTest::keyClick(window, Qt::Key_Right);
        QCOMPARE(backend.game()["hero"].toInt(),15);
        QTest::keyClick(window, Qt::Key_Space);
        QCOMPARE(window->property("panel").toString(),QString("pause"));
        QTest::keyClick(window, Qt::Key_Left);
        QCOMPARE(backend.game()["hero"].toInt(),15);
        QTest::keyClick(window, Qt::Key_F2);
        QCOMPARE(window->property("panel").toString(),QString("settings"));
        QTest::keyClick(window, Qt::Key_Return);
        QVERIFY(!backend.effects() && backend.music());
        QTest::keyClick(window, Qt::Key_Down);
        QTest::keyClick(window, Qt::Key_Space);
        QVERIFY(!backend.effects() && !backend.music());
        QTest::keyClick(window, Qt::Key_Up);
        QTest::keyClick(window, Qt::Key_Right);
        Backend saved(dir.filePath("progress"));
        QVERIFY(saved.effects() && !saved.music());
        QTest::keyClick(window, Qt::Key_Escape);
        QCOMPARE(window->property("panel").toString(),QString("pause"));
        QTest::keyClick(window, Qt::Key_Space);
        QTest::keyClick(window, Qt::Key_F1);
        QCOMPARE(window->property("panel").toString(),QString("help"));
        QTest::keyClick(window, Qt::Key_Escape);
        QTest::keyClick(window, Qt::Key_L);
        QCOMPARE(window->property("panel").toString(),QString("levels"));
        QTest::keyClick(window, Qt::Key_Escape);
        QCOMPARE(window->property("panel").toString(),QString());
        QTest::keyClick(window, Qt::Key_R);
        QCOMPARE(backend.game()["hero"].toInt(),14);
        QTest::keyClick(window, Qt::Key_G);
        QCOMPARE(window->property("panel").toString(),QString("generated"));
        QTest::keyClick(window, Qt::Key_Down);
        QTest::keyClick(window, Qt::Key_Return);
        QCOMPARE(window->property("panel").toString(),QString("endless"));
        QTest::keyClick(window, Qt::Key_Right);
        QCOMPARE(window->property("difficulty").toInt(),3);
        QTest::keyClick(window, Qt::Key_Return);
        const auto seed=backend.game()["seed"].toUInt();
        QVERIFY(seed>0);
        QCOMPARE(backend.records()["difficulty"].toInt(),3);
        const auto initial=backend.game();
        QTest::keyClick(window, Qt::Key_R);
        QCOMPARE(backend.game(),initial);
        QFile source(":/Endless.js");
        QVERIFY(source.open(QIODevice::ReadOnly));
        auto build=engine.evaluate(QString::fromUtf8(source.readAll())+"\nEndless.build");
        const auto route=build.call({seed,3}).property("route").toString().toLatin1();
        const int directions[]={0,Qt::Key_Up,Qt::Key_Right,Qt::Key_Down,Qt::Key_Left};
        for (auto key : route)
            QTest::keyClick(window, Qt::Key(directions[QByteArray(".URDL").indexOf(key)]));
        QCOMPARE(backend.game()["status"].toInt(),1);
        QCOMPARE(backend.records()["stage"].toInt(),2);
        QTest::keyClick(window, Qt::Key_G);
        for(int i=0;i<5;i++) QTest::keyClick(window, Qt::Key_Down);
        QTest::keyClick(window, Qt::Key_Return);
        QVERIFY(backend.clipboard().startsWith("OC2-3-"));
        QVERIFY(backend.clipboard().contains(':'));
        for(int i=0;i<3;i++) QTest::keyClick(window, Qt::Key_Up);
        QTest::keyClick(window, Qt::Key_Return);
        QCOMPARE(backend.game()["status"].toInt(),0);
        QCOMPARE(backend.game()["seed"].toUInt(),seed);
        QTRY_COMPARE_WITH_TIMEOUT(backend.game()["status"].toInt(),1,2000);
        QCOMPARE(backend.records()["stage"].toInt(),2);
        QCOMPARE(backend.game()["cleared"].toInt(),0);
        QTest::keyClick(window, Qt::Key_Return);
        QCOMPARE(backend.game()["status"].toInt(),0);
        QTest::keyClick(window, Qt::Key_L);
        QTest::keyClick(window, Qt::Key_Return);
        QCOMPARE(backend.game()["seed"].toInt(),0);

        QVERIFY2(warnings.isEmpty(), qPrintable(warnings.join('\n')));
        QCoreApplication::removeTranslator(&translator);
    }
};

QTEST_MAIN(OmaChipTests)
#include "omachip_tests.moc"

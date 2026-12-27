#include "backend.h"
#include "chip.h"
#include <QDir>
#include <QSaveFile>
#include <QStandardPaths>
#include <QSettings>
#include <QRegularExpression>
#include <QMediaDevices>
#include <QFutureWatcher>
#include <QtConcurrentRun>
#include <QClipboard>
#include <QGuiApplication>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QRandomGenerator>

namespace {
bool valid(const QStringList &rows) {
    const auto map=rows.join("");
    const auto width=rows.value(0).size();
    if (rows.size()<9 || width<13 || rows.size()>15 || width>17 ||
        rows.first()!=QString(width,'#') || rows.last()!=rows.first() ||
        map.count('@')!=1 || map.count('E')!=1 || map.count('!')>1 || map.count('^')>1 ||
        (map.count('p')!=0 && map.count('p')!=2) ||
        (map.count('q')!=0 && map.count('q')!=2) ||
        map.contains(QRegularExpression("[^#.@!*EkKbBuO~=+|iv>cXsAa%p^qjfF]"))) return false;
    for (const auto &row : rows)
        if (row.size()!=width || !row.startsWith('#') || !row.endsWith('#'))
            return false;
    return true;
}

QJsonArray deck() {
    QFile file(":/challenges.json");
    if (!file.open(QIODevice::ReadOnly)) qFatal("Missing challenges");
    const auto data=QJsonDocument::fromJson(file.readAll()).object();
    const auto rooms=data["rooms"].toArray();
    if (data["version"].toInt()!=1 || rooms.size()!=256) qFatal("Invalid challenge deck");
    return rooms;
}
}

Backend::Backend(const QString &savePath) : save(savePath) {
    if (save.isEmpty())
        save = QStandardPaths::writableLocation(QStandardPaths::AppDataLocation) + "/progress";
    QSettings settings(save+".ini",QSettings::IniFormat);
    sfx=settings.value("effects",true).toBool();
    soundtrack=settings.value("music",true).toBool();
    audio.enableEffects(sfx);
    QFile file(":/levels.txt");
    if (!file.open(QIODevice::ReadOnly)) qFatal("Missing campaign");
    levels = QString::fromUtf8(file.readAll()).trimmed().split("\n\n");
    for (const auto &entry : levels) {
        const auto lines = entry.split('\n');
        names << lines.first();
        if (!valid(lines.mid(2))) qFatal("Invalid map");
    }
    QFile progress(save);
    if (progress.open(QIODevice::ReadOnly))
        cleared = qBound(0, progress.readAll().trimmed().toInt(), int(levels.size()));
    load(qMin(cleared, int(levels.size()-1)));
}

void Backend::openAudio() {
    // Device enumeration loads the multimedia plugins. Keep that work out of
    // the first frame, then create and destroy the sink on the GUI thread.
    auto *probe=new QFutureWatcher<QAudioDevice>(this);
    connect(probe,&QFutureWatcher<QAudioDevice>::finished,this,[this,probe] {
        if (!audio.open(probe->result())) {
            error=tr("Audio output unavailable.");
            emit settingsChanged();
        }
        probe->deleteLater();
    });
    probe->setFuture(QtConcurrent::run([] { return QMediaDevices::defaultAudioOutput(); }));
}

void Backend::saveSettings() {
    QSettings settings(save+".ini",QSettings::IniFormat);
    settings.setValue("effects",sfx);
    settings.setValue("music",soundtrack);
    settings.sync();
    if (settings.status()!=QSettings::NoError) error=tr("Could not save audio settings.");
    emit settingsChanged();
}

void Backend::toggleEffects() {
    sfx=!sfx;
    audio.enableEffects(sfx);
    audio.trigger(Audio::Chip);
    saveSettings();
}

void Backend::toggleMusic() {
    soundtrack=!soundtrack;
    setListening(listening);
    saveSettings();
}

void Backend::setListening(bool active) {
    listening=active;
    audio.playMusic(active && soundtrack);
}

void Backend::load(int index) {
    if (index<0 || index>cleared || index>=levels.size()) return;
    level = index;
    seed=par=band=0;
    start(levels[index].split('\n').mid(2),chip_seconds(level),level);
}

void Backend::challenge(int number) {
    static const auto rooms=deck();
    if (number<1 || number>rooms.size()) return;
    const auto room=rooms.at(number-1).toObject();
    const auto rows=room["rows"].toVariant().toStringList();
    if (!valid(rows)) qFatal("Invalid challenge");
    if (room["seed"].toInt()!=number) qFatal("Invalid seed");
    seed=number;
    par=room["par"].toInt();
    band=room["band"].toInt();
    start(rows,room["seconds"].toInt(),room["track"].toInt());
}

quint32 Backend::randomSeed() const { return QRandomGenerator::global()->generate(); }

bool Backend::generated(quint32 number, const QVariantMap &room) {
    const auto rows=room.value("rows").toStringList();
    const auto route=room.value("route").toByteArray();
    const int seconds=room.value("seconds").toInt(), track=room.value("track").toInt();
    if (!number || !valid(rows) || seconds<1 || seconds>255 || track<0 || track>=Score::count())
        return false;
    // Test the route in isolation, without triggering sounds or progress.
    decltype(state) trial{};
    const auto map=rows.join("").toLatin1();
    std::copy(map.begin(),map.end(),trial.begin());
    chip_start(trial.data(),trial.size(),seconds,rows.first().size());
    for (auto key : route) {
        const int d=QByteArrayLiteral(".URDL").indexOf(key);
        if (d<1 || trial[263]) return false;
        chip_step(trial.data(),trial.size(),d);
        chip_step(trial.data(),trial.size(),0);
    }
    if (trial[263]!=1) return false;
    seed=number;
    par=route.size();
    band=room.value("difficulty").toInt();
    start(rows,seconds,track);
    return true;
}

QVariantMap Backend::records() const {
    QSettings settings(save+".ini",QSettings::IniFormat);
    return QJsonDocument::fromJson(settings.value("OC1").toByteArray()).object().toVariantMap();
}

void Backend::saveRecords(const QVariantMap &data) {
    QSettings settings(save+".ini",QSettings::IniFormat);
    settings.setValue("OC1",QJsonDocument::fromVariant(data).toJson(QJsonDocument::Compact));
    settings.sync();
    if (settings.status()!=QSettings::NoError) { saveError=true; emit changed(); }
}

void Backend::copyCode(const QString &code) { QGuiApplication::clipboard()->setText(code); }
QString Backend::clipboard() const { return QGuiApplication::clipboard()->text(); }

void Backend::start(const QStringList &rows, int seconds, int track) {
    audio.select(track);
    terrain=rows.join("");
    const auto map=terrain.toLatin1();
    cells=map.size();
    state.fill(0);
    std::copy(map.begin(),map.end(),state.begin());
    chip_start(state.data(),state.size(),seconds,rows.first().size());
    total = state[258];
    emit changed();
}

void Backend::step(int command) {
    if (command<0 || command>4 || state[263]) return;
    const auto before = state;
    const auto cue=chip_step(state.data(),state.size(),command);
    if (blood_last_trap_code()) qFatal("%s",blood_last_trap_msg());
    audio.trigger(Audio::Cue(cue));
    if (!seed && state[263]==1 && level>=cleared) {
        cleared = level+1;
        QSaveFile out(save);
        const auto data = QByteArray::number(cleared);
        saveError = !QDir().mkpath(QFileInfo(save).absolutePath()) ||
                    !out.open(QIODevice::WriteOnly) || out.write(data)!=data.size() || !out.commit();
    }
    // The subsecond phase is invisible.
    if (!std::equal(before.begin(),before.begin()+269,state.begin()) ||
        before[270]!=state[270] || before[271]!=state[271]) emit changed();
}

QVariantMap Backend::game() const {
    const auto r=state.data()+255;
    return {{"tiles",QString::fromLatin1(reinterpret_cast<const char*>(state.data()),cells)},
            {"hero",int(r[0])},{"bot",int(r[1])},{"remaining",int(r[3])},
            {"gold",int(r[4])},{"blue",int(r[5])},{"boots",int(r[6])},
            {"status",int(r[8])},{"time",int(r[9])},{"total",total},
            {"width",int(r[10])},{"coolant",int(r[11])},{"drone",int(r[12])},
            {"kits",int(r[15])},{"fuse",int(r[16])},{"terrain",terrain},
            {"seed",seed},{"band",band},{"par",par},
            {"level",level},{"names",names},{"hint",seed?QString():levels[level].section('\n',1,1)},
            {"cleared",cleared},{"saveError",saveError}};
}

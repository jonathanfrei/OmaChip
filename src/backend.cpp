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
        const auto rows=lines.mid(2);
        const auto map=rows.join("");
        const auto width=rows.value(0).size();
        if (rows.size()<9 || width<13 || width*rows.size()>255 ||
            rows.first()!=QString(width,'#') || rows.last()!=rows.first() ||
            map.count('@')!=1 || map.count('E')!=1 || map.count('!')>1 || map.count('^')>1 ||
            (map.count('p')!=0 && map.count('p')!=2) ||
            map.contains(QRegularExpression("[^#.@!*EkKbBuO~=+|iv>cXsAa%p^]"))) qFatal("Invalid map");
        for (const auto &row : rows)
            if (row.size()!=width || !row.startsWith('#') || !row.endsWith('#'))
                qFatal("Invalid boundary");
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
    audio.select(level);
    const auto rows = levels[index].split('\n').mid(2);
    const auto map = rows.join("").toLatin1();
    cells=map.size();
    state.fill(0);
    std::copy(map.begin(),map.end(),state.begin());
    chip_start(state.data(),state.size(),chip_seconds(level),rows.first().size());
    total = state[258];
    emit changed();
}

void Backend::step(int command) {
    if (command<0 || command>4 || state[263]) return;
    const auto before = state;
    const auto cue=chip_step(state.data(),state.size(),command);
    if (blood_last_trap_code()) qFatal("%s",blood_last_trap_msg());
    audio.trigger(Audio::Cue(cue));
    if (state[263]==1 && level>=cleared) {
        cleared = level+1;
        QSaveFile out(save);
        const auto data = QByteArray::number(cleared);
        saveError = !QDir().mkpath(QFileInfo(save).absolutePath()) ||
                    !out.open(QIODevice::WriteOnly) || out.write(data)!=data.size() || !out.commit();
    }
    // The subsecond phase is invisible.
    if (!std::equal(before.begin(),before.end()-1,state.begin())) emit changed();
}

QVariantMap Backend::game() const {
    const auto r=state.data()+255;
    return {{"tiles",QString::fromLatin1(reinterpret_cast<const char*>(state.data()),cells)},
            {"hero",int(r[0])},{"bot",int(r[1])},{"remaining",int(r[3])},
            {"gold",int(r[4])},{"blue",int(r[5])},{"boots",int(r[6])},
            {"status",int(r[8])},{"time",int(r[9])},{"total",total},
            {"width",int(r[10])},{"coolant",int(r[11])},{"drone",int(r[12])},
            {"level",level},{"names",names},{"hint",levels[level].section('\n',1,1)},
            {"cleared",cleared},{"saveError",saveError}};
}

#include "backend.h"
#include "chip.h"
#include <QDir>
#include <QSaveFile>
#include <QStandardPaths>
#include <QSettings>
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
        if (lines.size()!=11 || lines[2]!="#############" || lines[10]!=lines[2]
            || entry.count('@')!=1) qFatal("Invalid map");
        for (const auto &row : lines.mid(2))
            if (row.size()!=13 || !row.startsWith('#') || !row.endsWith('#'))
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
    const auto map = levels[index].split('\n').mid(2).join("").toLatin1();
    std::copy(map.begin(),map.end(),state.begin());
    chip_start(state.data(),state.size(),chip_seconds(level));
    total = state[120];
    emit changed();
}

void Backend::step(int command) {
    if (command<0 || command>4 || state[125]) return;
    const auto before = state;
    const auto cue=chip_step(state.data(),state.size(),command);
    if (blood_last_trap_code()) qFatal("%s",blood_last_trap_msg());
    audio.trigger(Audio::Cue(cue));
    if (state[125]==1 && level>=cleared) {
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
    return {{"tiles",QString::fromLatin1(reinterpret_cast<const char*>(state.data()),117)},
            {"hero",int(state[117])},{"bot",int(state[118])},{"remaining",int(state[120])},
            {"gold",int(state[121])},{"blue",int(state[122])},{"boots",int(state[123])},
            {"status",int(state[125])},{"time",int(state[126])},{"total",total},
            {"level",level},{"names",names},{"hint",levels[level].section('\n',1,1)},
            {"cleared",cleared},{"saveError",saveError}};
}

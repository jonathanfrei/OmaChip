#include "backend.h"
#include "chip.h"
#include <QDir>
#include <QSaveFile>
#include <QStandardPaths>

Backend::Backend(const QString &savePath) : save(savePath) {
    if (save.isEmpty())
        save = QStandardPaths::writableLocation(QStandardPaths::AppDataLocation) + "/progress";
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

void Backend::load(int index) {
    if (index<0 || index>cleared || index>=levels.size()) return;
    level = index;
    const auto map = levels[index].split('\n').mid(2).join("").toLatin1();
    std::copy(map.begin(),map.end(),state.begin());
    chip_start(state.data(),state.size(),100-level*5);
    total = state[120];
    emit changed();
}

void Backend::step(int command) {
    if (command<0 || command>4 || state[125]) return;
    const auto before = state;
    chip_step(state.data(),state.size(),command);
    if (blood_last_trap_code()) qFatal("%s",blood_last_trap_msg());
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

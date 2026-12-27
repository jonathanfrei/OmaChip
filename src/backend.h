#pragma once
#include <QObject>
#include <QVariantMap>
#include <array>
#include "audio.h"

class Backend : public QObject {
    Q_OBJECT
    Q_PROPERTY(QVariantMap game READ game NOTIFY changed)
    Q_PROPERTY(bool effects READ effects NOTIFY settingsChanged)
    Q_PROPERTY(bool music READ music NOTIFY settingsChanged)
    Q_PROPERTY(QString audioError READ audioError NOTIFY settingsChanged)
public:
    explicit Backend(const QString &savePath = {});
    QVariantMap game() const;
    bool effects() const { return sfx; }
    bool music() const { return soundtrack; }
    QString audioError() const { return error; }
    void openAudio();
    bool audioStarted() const { return audio.started(); }
    Q_INVOKABLE void toggleEffects();
    Q_INVOKABLE void toggleMusic();
    Q_INVOKABLE void setListening(bool active);
    Q_INVOKABLE void load(int index);
    Q_INVOKABLE void challenge(int seed);
    Q_INVOKABLE quint32 randomSeed() const;
    Q_INVOKABLE bool generated(quint32 seed, const QVariantMap &room);
    Q_INVOKABLE QVariantMap records() const;
    Q_INVOKABLE void saveRecords(const QVariantMap &data);
    Q_INVOKABLE void copyCode(const QString &code);
    Q_INVOKABLE QString clipboard() const;
    Q_INVOKABLE void step(int command);
signals:
    void changed();
    void settingsChanged();
private:
    QString save;
    QStringList levels, names;
    std::array<uint8_t,272> state{};
    int level = 0, cleared = 0, total = 0, cells = 0;
    quint32 seed = 0;
    int par = 0, band = 0;
    QString terrain;
    void start(const QStringList &rows, int seconds, int track);
    bool saveError = false;
    Audio audio;
    bool sfx=true;
    bool soundtrack=true, listening=false;
    QString error;
    void saveSettings();
};

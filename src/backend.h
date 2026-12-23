#pragma once
#include <QObject>
#include <QVariantMap>
#include <array>

class Backend : public QObject {
    Q_OBJECT
    Q_PROPERTY(QVariantMap game READ game NOTIFY changed)
public:
    explicit Backend(const QString &savePath = {});
    QVariantMap game() const;
    Q_INVOKABLE void load(int index);
    Q_INVOKABLE void step(int command);
signals:
    void changed();
private:
    QString save;
    QStringList levels, names;
    std::array<uint8_t,128> state{};
    int level = 0, cleared = 0, total = 0;
    bool saveError = false;
};

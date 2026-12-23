#pragma once
#include <QAudioSink>
#include <array>
#include <atomic>
#include <memory>
#include <vector>

class Audio {
public:
    enum Cue { Silent, Foot, Bump, Chip, Ready, Key, Unlock, Boots, Push, Bridge,
               Switch, Ice, Belt, Wade, Alert, Clear, Crash, Splash, Timeout, Count };
    Audio();
    ~Audio();
    bool open();
    void trigger(Cue cue);
    void enableEffects(bool on);
    void render(QSpan<float> stereo);
private:
    // Only immutable samples and atomic commands cross into the audio callback.
    std::array<std::vector<float>, Count> sounds;
    std::atomic<bool> effects{true};
    std::atomic<int> pending{Silent};
    struct Voice { int sound=Silent; size_t offset=0; };
    std::array<Voice,4> voices{};
    unsigned cursor=0;
    std::unique_ptr<QAudioSink> sink;
};

#pragma once
#include <QAudioSink>
#include <array>
#include <atomic>
#include <memory>
#include <vector>
#include "score.h"

class Audio {
public:
    enum Cue { Silent, Foot, Bump, Chip, Ready, Key, Unlock, Boots, Push, Bridge,
               Switch, Ice, Belt, Wade, Alert, Clear, Crash, Splash, Timeout,
               Overheat, Coolant, Toggle, Crumble, Kit, Lane, Fuse, Count };
    Audio();
    const std::vector<float> &clip(Cue cue) const { return sounds[cue]; }
    ~Audio();
    bool open(const QAudioDevice &device);
    bool started() const { return streaming; }
    void trigger(Cue cue);
    void enableEffects(bool on);
    void select(int level) { requested=level; }
    void playMusic(bool on) { playing=on; }
    void render(QSpan<float> stereo);
private:
    // Only immutable samples and atomic commands cross into the audio callback.
    std::array<std::vector<float>, Count> sounds;
    std::atomic<bool> effects{true};
    std::atomic<int> pending{Silent};
    std::atomic<int> requested{-1};
    std::atomic<bool> playing{false};
    std::atomic<bool> streaming{false};
    Score score;
    float gain=0;
    struct Voice { int sound=Silent; size_t offset=0; };
    std::array<Voice,4> voices{};
    unsigned cursor=0;
    std::unique_ptr<QAudioSink> sink;
};

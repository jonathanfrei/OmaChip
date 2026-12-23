#pragma once
#include <cstdint>

// A monophonic pulse lead, answering arpeggio, triangle bass and noise kit.
// Only the audio callback advances this sequencer.
class Score {
public:
    static int count();
    void start(int level);
    float next();
    int loopFrames() const { return 128*duration; }
private:
    void sequence();
    int track=0, tick=0, frame=0, duration=0;
    int leadFrame=0, leadLength=0;
    double lead=0, bass=0, arp=0;
    bool kick=false, snare=false;
    uint32_t noise=1;
};

#include "audio.h"
#include <fstream>
#include <iostream>

// Export mono signed PCM at 48 kHz. Effects are packed into one download;
// tracks are compressed separately so a phone only fetches the current loop.
int main() {
    Audio audio;
    std::ofstream effects("effects.pcm",std::ios::binary);
    std::ofstream manifest("sounds.json");
    manifest << "{\"tracks\":" << Score::count() << ",\"offsets\":[0";
    auto write=[](std::ostream &out,float sample) {
        const int16_t value=static_cast<int16_t>(sample*32767);
        out.put(char(value & 255)).put(char((value >> 8) & 255));
    };
    for(int i=1;i<Audio::Count;++i) {
        for(float sample : audio.clip(Audio::Cue(i))) write(effects,sample);
        manifest << "," << effects.tellp()/2;
    }
    manifest << "]}";
    for(int i=0;i<Score::count();++i) {
        Score score;
        score.start(i);
        std::ofstream out(std::to_string(i)+".raw",std::ios::binary);
        for(int n=0;n<score.loopFrames();++n) write(out,score.next());
        if (!out.flush()) return 1;
    }
    return !(effects.flush() && manifest.flush());
}

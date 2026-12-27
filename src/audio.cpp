#include "audio.h"
#include <cmath>

namespace {
constexpr int rate=48000;
struct Tone { int from, to, ms; float gain=.105f; };
}

Audio::Audio() {
    auto build=[this](Cue cue, std::initializer_list<Tone> notes) {
        for (auto note : notes) {
            double phase=0;
            const int length=note.ms*48;
            for (int i=0;i<length;++i) {
                const float t=float(i)/length;
                phase+=(note.from+(note.to-note.from)*t)/rate;
                phase-=std::floor(phase);
                const float envelope=std::min(1.f,i/72.f)*(1-t);
                sounds[cue].push_back(note.gain*envelope*(phase<.5 ? 1.f : -1.f));
            }
        }
    };
    build(Foot,{{165,85,24,.032f}});
    build(Bump,{{92,54,48,.052f}});
    build(Chip,{{784,784,60},{1175,1175,105}});
    build(Ready,{{784,784,65},{988,988,65},{1175,1175,65},{1568,1568,180}});
    build(Key,{{1047,1568,50},{1319,1319,110}});
    build(Unlock,{{180,85,45},{440,880,90}});
    build(Boots,{{330,494,85},{659,988,105}});
    build(Push,{{125,60,86,.075f}});
    build(Bridge,{{250,64,90},{490,250,65}});
    build(Switch,{{392,392,55},{784,784,130}});
    build(Ice,{{820,1050,70,.032f}});
    build(Belt,{{185,220,48,.043f}});
    build(Wade,{{255,385,55,.045f}});
    build(Alert,{{880,880,78,.065f}});
    build(Clear,{{523,523,95},{659,659,95},{784,784,95},{1047,1047,160},
                 {784,784,80},{1047,1047,380}});
    build(Crash,{{380,58,170},{180,43,320}});
    build(Splash,{{520,105,180},{330,72,160},{165,45,230}});
    build(Timeout,{{440,440,150},{349,349,150},{262,131,370}});
    build(Overheat,{{420,55,160,.095f},{260,42,240,.08f}});
    build(Coolant,{{560,1120,55,.042f},{890,1490,90,.038f}});
    build(Toggle,{{1200,1200,30,.06f},{660,660,35,.06f},{1320,1320,45,.05f}});
    build(Crumble,{{125,42,120,.06f},{85,36,100,.05f}});
    build(Kit,{{225,470,45},{350,710,68}});
    build(Lane,{{1380,380,86,.06f},{380,1650,125,.06f}});
    build(Fuse,{{740,740,35},{370,370,35},{1480,1480,90}});
}

Audio::~Audio() {
    if (sink) sink->reset();
}

bool Audio::open(const QAudioDevice &device) {
    QAudioFormat format;
    format.setSampleRate(rate);
    format.setChannelCount(2);
    format.setSampleFormat(QAudioFormat::Float);
    if (!device.isFormatSupported(format)) return false;
    sink=std::make_unique<QAudioSink>(device,format);
    if (sink->isNull()) return false;
    sink->start([this](QSpan<float> buffer){
        render(buffer);
        streaming.store(true,std::memory_order_relaxed);
    });
    return sink->error()==QtAudio::NoError;
}

void Audio::enableEffects(bool on) {
    effects=on;
    if (!on) pending=Silent;
}

void Audio::trigger(Cue cue) {
    if (effects && cue!=Silent) pending=cue;
}

void Audio::render(QSpan<float> stereo) {
    const int level=requested.exchange(-1);
    if (level>=0) { score.start(level); gain=0; }
    const bool music=playing;
    const int cue=pending.exchange(Silent);
    if (!effects) voices={};
    else if (cue) voices[cursor++%voices.size()]={cue,0};
    for (qsizetype i=0;i<stereo.size();i+=2) {
        gain=std::clamp(gain+(music ? .001f : -.001f),0.f,1.f);
        float sample=gain>0 ? score.next()*gain : 0;
        for (auto &voice : voices) {
            const auto &clip=sounds[voice.sound];
            if (voice.offset<clip.size()) sample+=clip[voice.offset++];
        }
        stereo[i]=stereo[i+1]=sample;
    }
}

#include "score.h"
#include <algorithm>
#include <cmath>

namespace {
// Eighth notes: 1 is the tonic, 8 is its octave, '-' ties, '.' rests.
// The first four bars introduce the theme; the last four answer it.
struct Tune {
    int bpm, tonic;
    bool minor;
    const char *roots, *lead, *drums;
    double duty;
};
constexpr Tune tunes[] = {
    // Cold Boot
    {108,60,false,"16451425",
     "1.35-3.2" "1-6.5-3." "4.68-654" "2--.3.2."
     "1.358-75" "6-4.3-2." "246.5.42" "5--.2-..","k.s.k.s.",.5},
    // Key Exchange
    {116,62,true,"17451675",
     "1.1.35.6" "7-5.42.." ".46.54.2" "3.2.5-.."
     "8-5.31.3" "6.6.84.." "7.5.42.4" "5-32.2..","k.sk..s.",.25},
    // Dry Dock
    {96,57,false,"14511465",
     "3--.5.31" "4-6.8-6." "7.54.2-." "3---1..."
     "5-3.1.35" "6--.4.32" "1.36.8-6" "5---2...","k.s..ks.",.5},
    // Contact
    {124,59,true,"13641745",
     "13.5.31." "35.7.53." "68.6.53." "42.4.6.."
     "135.8.53" "7.57.42." "46.84.62" "5..2.5..","kks...sk",.25},
    // Slipstream
    {132,65,false,"15644125",
     "8-753-21" "2-457-54" "3-568-65" "4--.6--."
     "4-568-96" "5-321-35" "6-429-64" "5---7-..","k.s.kks.",.375},
    // Downlink
    {128,57,true,"16751475",
     "1.35.8.5" ".63.1-36" "7.42.7.4" ".52.7-25"
     "8.53.1.3" ".46.8-64" "7.54.2.4" "5.7.5-..","k.s.k.sk",.25},
    // Deep Sleep
    {84,62,true,"16437145",
     "5---3.2-" "1--.6--." "4-2.1---" "3--.5--."
     "7---5.4-" "3-5.8--." "6--.4.2-" "5-----..","k...s..k",.5},
    // Watchdog
    {138,58,true,"11561745",
     "1.15.1.3" "1.18.5.." "2.25.7.5" "6.63.1.."
     "1.35.8.5" "7.24.7.." "4.46.8.6" "52.52.7.","k.ksk.s.",.125},
    // Hot Swap
    {144,60,true,"14651765",
     "135.31.5" "468.64.6" "681.36.8" "75.25.72"
     "8.531.35" "7.542.47" "6.318.63" "5-72.5..","k.sk.ks.",.375},
    // Last Signal
    {152,62,true,"16731465",
     "1-358.53" "6-318.63" "7-245.72" "3-57.5.3"
     "8.583.51" "6.486.42" "8-635.31" "5.275-..","kks.k.sk",.25},
    // Heat Sink
    {160,64,true,"14561564",
     "1358-531" "468-864." "7.51.357" "53-48-32"
     "1358-531" "6.48-642" "7.5.1.3." "8-75-3..","k.sk.ksk",.25},
    // Flip Side
    {120,61,false,"16457145",
     "1.3.5.8-" "7.5.4.2." "3.5.6.8-" "7.5.4.3."
     "1.3.5.6-" "8.7.5.4." "3.6.4.2." "5---3...","k..s.ks.",.5},
    // Thin Trace
    {156,63,true,"12561451",
     "135.724." "5.813.57" "8.647.32" "1.275.3-"
     "135.724." "5.816.57" "8.647.32" "5-275-..","k.ksk.ks",.125},
    // Twin Ports
    {128,65,false,"15364514",
     "8.7.8.5." "6.5.6.4." "3.4.5.1." "2.3.4.5."
     "8.7.8.5." "6.5.6.4." "3.6.5.4." "5-6-8-..","k...skks",.5},
    // Cross Traffic
    {168,60,true,"11561574",
     "1.1.3.5." "8.5.3.2." "1.1.3.6." "7.6.5-.."
     "8.8.7.5." "6.5.4.2." "3.5.6.7." "8---2...","kks.ksk.",.25},
    // Live Cargo
    {112,58,true,"16431751",
     "5-3-2-3-" "6-5-4-5-" "7-5-4-2-" "3---5---"
     "8-6-5-4-" "3-2-1-2-" "4-5-6-3-" "5---5...","k...s..k",.5},
    // Cold Storage
    {136,66,true,"14561741",
     "83.57.48" "7.46.35." "6.24.13." "2.35.7.."
     "83.57.48" "7.46.35." "6.28.64." "5-7-8-..","k.s.kk.s",.25},
    // One Way Out
    {148,61,true,"13451647",
     "11.31.35" ".51.13.." "22.42.46" ".64.24.."
     "33.53.57" ".75.35.." "44.64.74" "8-64-5..","kksk.ksk",.25},
    // Vault Shift
    {100,59,false,"15426315",
     "1---3.5-" "6---8.5-" "4---6.5-" "2---3.5-"
     "8-635.31" "7-542.46" "6-428.57" "5---1...","k..s..k.",.5},
    // Final Relay
    {176,62,true,"16745164",
     "1357248." "5313572." "1357248." "631.7.5."
     "8.7.5.3." "6.5.4.2." "3.5.1.2." "8-75-8-.","kkskksk.",.125},
    // Foldaway
    {114,63,false,"14261545",
     "3.2-1.56" "8.6-4.31" ".24.6-42" "3.1-5-.."
     "3.2-5.68" "9.7-5.32" ".46.8-64" "2.5-1-..","k.s..ksk",.375},
    // Split Signal
    {134,58,true,"15461725",
     "1..61.53" ".72..754" "3..83.65" ".42..465"
     "1..61.58" ".79..752" "4.6.3.52" "1--.1...","k..sk.sk",.25},
    // Six Seconds
    {144,64,false,"16254125",
     "5.35.13." "6.46.24." "7.57.35." "86.42-.."
     "8.68.46." "5.35.13." "2.46.85." "74.32-..","k.s.kksk",.125},
    // Two Rivers
    {102,60,true,"14731625",
     ".1-342-." ".4-653-." "7--5.432" "3-5-1-.."
     ".8-675-." ".6-453-." "2--4.568" "7-2-1-..","k..s.k.s",.5},
    // Freight Line
    {126,56,true,"11645174",
     "31.31.51" "31.31.81" "46.46.86" "54.32-.."
     "53.53.73" "64.64.84" "75.75.25" "41.32-..","kk.s.k.s",.25},
    // Phase Return
    {139,65,true,"13672451",
     "8-6.3.2." ".35-6.3." "4-2.7.5." ".72-3.5."
     "6-4.2.1." ".24-5.2." "5-3.8.7." ".53-1-..","k.sk.s.k",.375},
    // Delay Line
    {152,61,false,"16423515",
     "2.3-52.3" "-56.8-6." "4.5-74.5" "-78.9-7."
     "5.6-85.6" "-83.5-3." "2.1-42.1" "-45.3-..","k.s.ksk.",.25},
    // Watch Channel
    {158,57,true,"15164275",
     "11.5.611" ".3.4.53." "11.5.811" ".6.5.46."
     "44.8.644" ".2.3.42." "77.2.577" ".5.2.1-.","kks.k.sk",.125},
    // Reserve Power
    {118,64,true,"12746135",
     "1---5.76" "4.26--42" "7---3.54" "2.46--5."
     "8---6.42" "3.15--31" "5---7.98" "5.32--1.","k..sk.s.",.5},
    // Last Junction
    {170,59,true,"14621745",
     "1.358.23" "4.681.56" "8.642.31" "2.457-5."
     "8.531.76" "7.425.43" "6.248.65" "3.521--.","kks.ksks",.25}
};
constexpr bool valid() {
    for (const auto &song : tunes) {
        for (int i=0;i<64;++i) if (!song.lead[i]) return false;
        if (song.lead[64]) return false;
    }
    return true;
}
static_assert(valid());

double pitch(const Tune &song, int degree, int octave) {
    constexpr int modes[2][7]={{0,2,4,5,7,9,11},{0,2,3,5,7,8,10}};
    const int midi=song.tonic+12*(octave+degree/7)+modes[song.minor][degree%7];
    return 440.*std::exp2((midi-69)/12.)/48000.;
}
double cycle(double t) { return t-std::floor(t); }
double pulse(double t,double duty) { return (cycle(t)<duty ? 1. : 0.)-duty; }
double triangle(double t) { return 1.-4.*std::abs(cycle(t)-.5); }
double gate(int i,int length) {
    return std::clamp(std::min(i/120.,(length-i)/480.),0.,1.);
}
}

int Score::count() { return sizeof(tunes)/sizeof(tunes[0]); }

void Score::start(int level) {
    *this=Score{};
    track=level%count();
    duration=48000*30/tunes[track].bpm;
}

void Score::sequence() {
    const Tune &song=tunes[track];
    const int bar=(tick/8)%8, step=tick%8, root=song.roots[bar]-'1';
    const bool reprise=tick>=64;
    const int pos=tick%64;
    const char note=song.lead[pos];
    if (note!='-') {
        leadFrame=0;
        int beats=1;
        while (pos+beats<64 && song.lead[pos+beats]=='-') ++beats;
        leadLength=beats*duration-duration/8;
        lead=note=='.' ? 0 : pitch(song,note-'1',reprise && bar==7 ? 1 : 0);
    }
    constexpr int pattern[]={0,2,4,7,4,2,7,4};
    bass=pitch(song,root+(step==4 ? 4 : 0),-2+(step%4==3));
    arp=pitch(song,root+pattern[(step+(reprise ? 3 : 0))%8],-1);
    kick=song.drums[step]=='k';
    snare=song.drums[step]=='s' || (bar==7 && step==7);
}

float Score::next() {
    if (!frame) sequence();
    const auto &song=tunes[track];
    const double t=double(frame)/duration;
    double out=0;
    if (lead && leadFrame<leadLength)
        out+=.072*pulse(leadFrame*lead,song.duty)*gate(leadFrame,leadLength)
             *(1.-.45*leadFrame/leadLength);
    const bool reprise=tick>=64;
    if (tick%2==0 || (reprise && tick%4==3))
        out+=.065*triangle(frame*bass)*gate(frame,duration)*(1.-t);
    if (tick%2 || reprise)
        out+=.036*pulse(frame*arp,.5)*gate(frame,duration)*(1.-t)*(1.-t);
    noise=noise*1664525u+1013904223u;
    const double hiss=(noise>>16)/32768.-1.;
    if (kick && frame<4800)
        out+=.062*triangle(frame*(160.-.011*frame)/48000.)*gate(frame,4800)*(1.-frame/4800.);
    const int tail=snare ? 3900 : 1050;
    if (frame<tail) out+=hiss*(snare ? .044 : .016)*(1.-double(frame)/tail);
    ++leadFrame;
    if (++frame==duration) {
        frame=0;
        tick=(tick+1)%128;
        if (!tick) noise=1;
    }
    return float(out);
}

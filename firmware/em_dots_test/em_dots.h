// Six electromechanical braille dots (enclosure/em_cell) on 3 x DRV8833.
//
// Uses exactly the six GPIOs the coin motors used. All three chips share the
// input lines; only the chip whose nSLEEP is HIGH does anything, so one dot
// moves at a time.
//
//   dot:      1    2    3    4    5    6
//   chip:     0A   0B   1A   1B   2A   2B
//   AIN1 = EM_A    BIN1 = EM_B    AIN2 = BIN2 = EM_DIR   (all chips)
//
//   raise A: A=PWM  DIR=0 B=0   -> A drives forward, B coasts
//   lower A: A=/PWM DIR=1 B=1   -> A drives reverse, B brakes (no current)
//
// Wiring: 10k from every nSLEEP (EEP) to GND so nothing moves while the ESP32
// boots; open the board's sleep jumper if it ties EEP to VCC. VM = 5 V with
// 1000 uF. If a dot moves the wrong way, swap its two coil wires.
#ifndef EM_DOTS_H
#define EM_DOTS_H

static const int EM_SLEEP[3] = { 21, 22, 4 };
static const int EM_A = 13, EM_B = 15, EM_DIR = 2;

#define EM_PWM_HZ   20000
#define EM_FULL     1023     // 10-bit
// The 34 SWG coil is ~2.4 ohm: full 5 V would pull ~1.8 A, over the DRV8833's
// 1.5 A. Raising uses fast decay and lowering slow decay, hence two duties for
// the same ~1.2 A.
#define EM_DUTY_UP   870     // 85 %
#define EM_DUTY_DOWN 680     // 66 %
#define EM_PULSE_MS  50

static void em_dots_move(int dot, bool up) {            // dot 0..5
  const int me = (dot & 1) ? EM_B : EM_A, rest = up ? 0 : EM_FULL;
  ledcWrite(EM_A, rest);                                // set while asleep: no glitch
  ledcWrite(EM_B, rest);
  digitalWrite(EM_DIR, up ? LOW : HIGH);
  digitalWrite(EM_SLEEP[dot / 2], HIGH);
  delay(2);                                             // nSLEEP wake-up is 1 ms
  ledcWrite(me, up ? EM_DUTY_UP : EM_FULL - EM_DUTY_DOWN);
  delay(EM_PULSE_MS);
  ledcWrite(me, rest);
  delay(2);                                             // let the coil current die
  digitalWrite(EM_SLEEP[dot / 2], LOW);
}

// bit 0 = dot 1. Every dot is pulsed, even an unchanged one, so a dot that was
// knocked out of place is corrected on the next letter.
static void em_dots_show(unsigned char mask) {
  for (int i = 0; i < 6; i++) em_dots_move(i, (mask >> i) & 1);
}

static void em_dots_begin() {
  for (int i = 0; i < 3; i++) { pinMode(EM_SLEEP[i], OUTPUT); digitalWrite(EM_SLEEP[i], LOW); }
  pinMode(EM_DIR, OUTPUT);
#if ESP_ARDUINO_VERSION_MAJOR >= 3
  ledcAttach(EM_A, EM_PWM_HZ, 10);
  ledcAttach(EM_B, EM_PWM_HZ, 10);
#else
#error "em_dots.h needs ESP32 Arduino core 3.x"
#endif
  em_dots_show(0);                                      // known state
}
#endif

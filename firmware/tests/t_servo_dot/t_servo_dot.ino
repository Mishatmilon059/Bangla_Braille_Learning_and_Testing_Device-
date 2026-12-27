// Bench test and calibration for ONE servo dot on GPIO 21 (ESP32 core 3.x).
// Serial 115200:  u = up, d = down, l = loop 10 times,
//                 a number (500-2400) = go to that pulse width in microseconds.
// Rest a finger on the dot. If it is not flush when down or not full height
// when up, find the pulse widths that are right; the difference from
// 1025 / 1975 is that dot's SERVO_TRIM_US in servo_dots.h.
static const int PIN = 21;
static void go(uint32_t us) { ledcWrite(PIN, us * 16384UL / 20000UL); Serial.printf("%lu us\n", (unsigned long)us); }
void setup() { Serial.begin(115200); ledcAttach(PIN, 50, 14); go(1025); Serial.println("u, d, l or a pulse width"); }
void loop() {
  if (!Serial.available()) return;
  String s = Serial.readStringUntil('\n'); s.trim();
  if (s == "u") go(1975);
  else if (s == "d") go(1025);
  else if (s == "l") for (int i = 0; i < 10; i++) { go(1975); delay(500); go(1025); delay(500); }
  else if (s.toInt() >= 500 && s.toInt() <= 2400) go(s.toInt());
}

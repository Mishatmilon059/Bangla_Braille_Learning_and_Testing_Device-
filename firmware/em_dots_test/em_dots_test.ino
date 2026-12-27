// Bench test for the electromechanical dots. Serial 115200: type 1-6 to toggle
// a dot, 0 to lower all, a to raise all.
#include "em_dots.h"
static unsigned char mask = 0;
void setup() { Serial.begin(115200); em_dots_begin(); Serial.println("ready: 1-6 toggle, 0 none, a all"); }
void loop() {
  if (!Serial.available()) return;
  char c = Serial.read();
  if (c >= '1' && c <= '6') mask ^= 1 << (c - '1');
  else if (c == '0') mask = 0;
  else if (c == 'a') mask = 63;
  else return;
  em_dots_show(mask);
  Serial.printf("dots 0x%02x\n", mask);
}

// Servo-driven dots (enclosure/servo_cell) in place of the coin motors.
// Turn on with DOT_SERVO 1 in pins.h; everything that calls motor_set() then
// pushes a dot up instead of vibrating.
//
// Wiring: SG90 signal wires straight to PIN_MOTOR[i] (NOT through the
// ULN2803A), red to a separate 5 V 2 A supply with 1000 uF across it, brown to
// the common ground.
#ifndef SERVO_DOTS_H
#define SERVO_DOTS_H

#define SERVO_DOWN_US 1025
#define SERVO_UP_US   1975          // 90 degrees further; either direction works
// Microseconds to add for a dot that does not sit fully down or up.
// Find the values with firmware/tests/t_servo_dot.
static const int SERVO_TRIM_US[6] = { 0, 0, 0, 0, 0, 0 };
#define SERVO_MOVE_MS 300           // longer than the slowest move under load

static uint32_t g_servo_t[6];
static bool g_servo_on[6];

static void servo_dot_set(int i, bool up) {
  // Dots that finished moving get no more pulses: silent, no current, and the
  // flat top of the cam carries the finger without the motor.
  for (int k = 0; k < 6; k++)
    if (k != i && g_servo_on[k] && millis() - g_servo_t[k] >= SERVO_MOVE_MS) { ledcWrite(PIN_MOTOR[k], 0); g_servo_on[k] = false; }
  uint32_t us = (up ? SERVO_UP_US : SERVO_DOWN_US) + SERVO_TRIM_US[i];
  ledcWrite(PIN_MOTOR[i], us * 16384UL / 20000UL);
  g_servo_t[i] = millis();
  g_servo_on[i] = true;
}

static void servo_dots_begin() {    // one at a time, to keep the supply calm
  for (int i = 0; i < 6; i++) { ledcAttach(PIN_MOTOR[i], 50, 14); servo_dot_set(i, false); delay(SERVO_MOVE_MS); }
}
#endif

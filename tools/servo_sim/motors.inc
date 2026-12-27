static void motors_begin() {
#if DOT_SERVO
  servo_dots_begin();
#else
  for (int i = 0; i < 6; i++) {
    pinMode(PIN_MOTOR[i], OUTPUT);
    digitalWrite(PIN_MOTOR[i], MOTOR_ACTIVE_HIGH ? LOW : HIGH);
  }
#endif
}

static inline void motor_set(int i, bool on) {
#if DOT_SERVO
  servo_dot_set(i, on);
#else
  digitalWrite(PIN_MOTOR[i], (MOTOR_ACTIVE_HIGH ? on : !on) ? HIGH : LOW);
#endif
}

static void motors_all_off() {
  for (int i = 0; i < 6; i++) motor_set(i, false);
}

// Buzz the raised dots of a pattern simultaneously.
static void motors_show_pattern(uint8_t mask, uint16_t ms) {
  for (int i = 0; i < 6; i++) motor_set(i, mask & (1 << i));
  delay(ms);
  motors_all_off();
}

// Buzz the raised dots one at a time, in dot order. Easier to distinguish by
// touch than all-at-once when the learner is still building the mental map.
static void motors_show_sequential(uint8_t mask, uint16_t on_ms, uint16_t gap_ms) {
  for (int i = 0; i < 6; i++) {
    if (!(mask & (1 << i))) continue;
    motor_set(i, true);
    delay(on_ms);
    motor_set(i, false);
    delay(gap_ms);
  }
}


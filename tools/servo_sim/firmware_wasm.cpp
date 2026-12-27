// The real pins.h, servo_dots.h and motors_show_sequential(), as WebAssembly.
// motors.inc is cut out of hardware.h by build.mjs.
typedef unsigned char uint8_t; typedef unsigned short uint16_t; typedef unsigned int uint32_t;
#define OUTPUT 3
#define LOW 0
#define HIGH 1
#define IMPORT(t, f) extern "C" __attribute__((import_module("env"), import_name(#f))) t f
IMPORT(void, pinMode)(int, int); IMPORT(void, digitalWrite)(int, int); IMPORT(void, delay)(int); IMPORT(uint32_t, millis)();
IMPORT(void, ledcAttach)(int, int, int); IMPORT(void, ledcWrite)(int, uint32_t);
#include "../../firmware/t12_ml_complete/pins.h"
#undef DOT_SERVO
#define DOT_SERVO 1
#include "../../firmware/t12_ml_complete/servo_dots.h"
#include "motors.inc"
extern "C" __attribute__((export_name("begin"))) void begin() { motors_begin(); }
extern "C" __attribute__((export_name("sequential"))) void sequential(int m, int on, int gap) { motors_show_sequential((uint8_t)m, on, gap); }

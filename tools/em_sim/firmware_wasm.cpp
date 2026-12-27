// Compiles the real firmware/em_dots_test/em_dots.h to WebAssembly. The Arduino
// calls become imports that drive the physics model in physics.js.
#define ESP_ARDUINO_VERSION_MAJOR 3
#define OUTPUT 3
#define LOW 0
#define HIGH 1
#define IMPORT(f) extern "C" __attribute__((import_module("env"), import_name(#f))) void f
IMPORT(pinMode)(int, int); IMPORT(digitalWrite)(int, int); IMPORT(delay)(int);
IMPORT(ledcAttach)(int, int, int); IMPORT(ledcWrite)(int, int);
#include "../../firmware/em_dots_test/em_dots.h"
extern "C" __attribute__((export_name("begin"))) void begin() { em_dots_begin(); }
extern "C" __attribute__((export_name("show"))) void show(int m) { em_dots_show((unsigned char)m); }

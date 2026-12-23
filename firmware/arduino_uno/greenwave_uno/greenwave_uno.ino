/*
 * GreenWave AI — Arduino Uno Safety Traffic Controller Firmware
 *
 * LED Pin Mapping (12 LEDs on D2-D13):
 *   Intersection 1 - Head 1: Red=D2, Yellow=D3, Green=D4
 *   Intersection 1 - Head 2: Red=D5, Yellow=D6, Green=D7
 *   Intersection 2 - Head 1: Red=D8, Yellow=D9, Green=D10
 *   Intersection 2 - Head 2: Red=D11, Yellow=D12, Green=D13
 *
 * Serial Link to NodeMCU ESP8266 (Pin-Conflict-Free):
 *   SoftwareSerial RX = A0 (from NodeMCU D1 / GPIO5)
 *   SoftwareSerial TX = A1 (to Voltage Divider -> NodeMCU D2 / GPIO4)
 *   Common GND required. Do NOT connect 5V pins together.
 *
 * Protocol (9600 baud, XOR checksum *XX):
 *   CMD|<seq>|<mode>|<i1_req>|<i2_req>|<g1_ms>|<g2_ms>*XX
 *   PING|<seq>*XX
 *   LED_TEST|<idx_0_11>*XX
 *
 * Safety Authority:
 *   Arduino Uno retains final authority over all LED outputs.
 *   Conflicting greens are impossible; all transitions enforce
 *   GREEN -> YELLOW -> ALL_RED -> NEXT_GREEN.
 */

#include <SoftwareSerial.h>

// SoftwareSerial on A0 (RX) and A1 (TX) to avoid D10/D11 LED conflict
static const uint8_t SS_RX_PIN = A0;
static const uint8_t SS_TX_PIN = A1;
SoftwareSerial linkSerial(SS_RX_PIN, SS_TX_PIN);

// 12 LED Pins (D2..D13)
static const uint8_t LED_PINS[12] = {
  2, 3, 4,    // 0: I1_H1_R, 1: I1_H1_Y, 2: I1_H1_G
  5, 6, 7,    // 3: I1_H2_R, 4: I1_H2_Y, 5: I1_H2_G
  8, 9, 10,   // 6: I2_H1_R, 7: I2_H1_Y, 8: I2_H1_G
  11, 12, 13  // 9: I2_H2_R, 10: I2_H2_Y, 11: I2_H2_G
};

enum OperatingMode {
  MODE_SAFE_FALLBACK = 0,
  MODE_MANUAL = 1,
  MODE_AI = 2,
  MODE_ESTOP = 3,
  MODE_TEST = 4
};

enum TargetHead {
  TARGET_ALL_RED = 0,
  TARGET_H1_GREEN = 1,
  TARGET_H2_GREEN = 2
};

enum TransitionPhase {
  PH_ALL_RED = 0,
  PH_H1_GREEN = 1,
  PH_H1_YELLOW = 2,
  PH_H1_ALL_RED_CLEAR = 3,
  PH_H2_GREEN = 4,
  PH_H2_YELLOW = 5,
  PH_H2_ALL_RED_CLEAR = 6
};

struct IntersectionFSM {
  TransitionPhase phase;
  TargetHead target;
  TargetHead pendingAfterClear;
  unsigned long phaseStartMs;
  unsigned long greenDurationMs;
};

// Safety timing constants (ms)
static const unsigned long YELLOW_DURATION_MS   = 2500UL;
static const unsigned long ALL_RED_CLEAR_MS     = 1500UL;
static const unsigned long MIN_GREEN_MS         = 3000UL;
static const unsigned long MAX_GREEN_MS         = 30000UL;
static const unsigned long DEFAULT_GREEN_MS     = 8000UL;
static const unsigned long WATCHDOG_TIMEOUT_MS  = 10000UL;
static const unsigned long TELEMETRY_INTERVAL_MS = 500UL;

OperatingMode currentMode = MODE_SAFE_FALLBACK;
IntersectionFSM int1 = { PH_ALL_RED, TARGET_ALL_RED, TARGET_ALL_RED, 0, DEFAULT_GREEN_MS };
IntersectionFSM int2 = { PH_ALL_RED, TARGET_ALL_RED, TARGET_ALL_RED, 0, DEFAULT_GREEN_MS };

unsigned long lastValidCommMs = 0;
unsigned long lastTelemetryMs = 0;
int testLedIndex = -1;

// Serial line buffer
static const uint8_t RX_BUF_SIZE = 96;
char rxBuf[RX_BUF_SIZE];
uint8_t rxPos = 0;

uint8_t computeXor(const char* s, size_t len) {
  uint8_t x = 0;
  for (size_t i = 0; i < len; i++) {
    x ^= (uint8_t)s[i];
  }
  return x;
}

void sendFramedLine(SoftwareSerial& port, const char* payload) {
  uint8_t cs = computeXor(payload, strlen(payload));
  port.print(payload);
  port.print('*');
  if (cs < 16) port.print('0');
  port.println(cs, HEX);
}

void allLedsOff() {
  for (uint8_t i = 0; i < 12; i++) {
    digitalWrite(LED_PINS[i], LOW);
  }
}

void applyIntersectionOutputs(uint8_t basePinIdx, TransitionPhase ph) {
  // basePinIdx: 0 for Intersection 1 (D2..D7), 6 for Intersection 2 (D8..D13)
  uint8_t h1R = LED_PINS[basePinIdx + 0];
  uint8_t h1Y = LED_PINS[basePinIdx + 1];
  uint8_t h1G = LED_PINS[basePinIdx + 2];
  uint8_t h2R = LED_PINS[basePinIdx + 3];
  uint8_t h2Y = LED_PINS[basePinIdx + 4];
  uint8_t h2G = LED_PINS[basePinIdx + 5];

  // Guarantee mutual exclusion before writing HIGH
  digitalWrite(h1R, LOW); digitalWrite(h1Y, LOW); digitalWrite(h1G, LOW);
  digitalWrite(h2R, LOW); digitalWrite(h2Y, LOW); digitalWrite(h2G, LOW);

  switch (ph) {
    case PH_H1_GREEN:
      digitalWrite(h1G, HIGH);
      digitalWrite(h2R, HIGH);
      break;
    case PH_H1_YELLOW:
      digitalWrite(h1Y, HIGH);
      digitalWrite(h2R, HIGH);
      break;
    case PH_H2_GREEN:
      digitalWrite(h1R, HIGH);
      digitalWrite(h2G, HIGH);
      break;
    case PH_H2_YELLOW:
      digitalWrite(h1R, HIGH);
      digitalWrite(h2Y, HIGH);
      break;
    case PH_ALL_RED:
    case PH_H1_ALL_RED_CLEAR:
    case PH_H2_ALL_RED_CLEAR:
    default:
      digitalWrite(h1R, HIGH);
      digitalWrite(h2R, HIGH);
      break;
  }
}

void requestTarget(IntersectionFSM& fsm, TargetHead desired, unsigned long now) {
  if (desired == fsm.target) return;
  fsm.target = desired;

  if (fsm.phase == PH_H1_GREEN && desired != TARGET_H1_GREEN) {
    fsm.pendingAfterClear = desired;
    fsm.phase = PH_H1_YELLOW;
    fsm.phaseStartMs = now;
  } else if (fsm.phase == PH_H2_GREEN && desired != TARGET_H2_GREEN) {
    fsm.pendingAfterClear = desired;
    fsm.phase = PH_H2_YELLOW;
    fsm.phaseStartMs = now;
  } else if (fsm.phase == PH_ALL_RED) {
    if (desired == TARGET_H1_GREEN) {
      fsm.phase = PH_H1_GREEN;
      fsm.phaseStartMs = now;
    } else if (desired == TARGET_H2_GREEN) {
      fsm.phase = PH_H2_GREEN;
      fsm.phaseStartMs = now;
    }
  } else {
    // Already in yellow or all-red clearance: update pending target safely
    fsm.pendingAfterClear = desired;
  }
}

void updateFsm(IntersectionFSM& fsm, unsigned long now) {
  unsigned long elapsed = now - fsm.phaseStartMs;

  switch (fsm.phase) {
    case PH_H1_YELLOW:
      if (elapsed >= YELLOW_DURATION_MS) {
        fsm.phase = PH_H1_ALL_RED_CLEAR;
        fsm.phaseStartMs = now;
      }
      break;
    case PH_H1_ALL_RED_CLEAR:
      if (elapsed >= ALL_RED_CLEAR_MS) {
        if (fsm.pendingAfterClear == TARGET_H2_GREEN && currentMode != MODE_ESTOP) {
          fsm.phase = PH_H2_GREEN;
        } else if (fsm.pendingAfterClear == TARGET_H1_GREEN && currentMode != MODE_ESTOP) {
          fsm.phase = PH_H1_GREEN;
        } else {
          fsm.phase = PH_ALL_RED;
        }
        fsm.phaseStartMs = now;
      }
      break;
    case PH_H2_YELLOW:
      if (elapsed >= YELLOW_DURATION_MS) {
        fsm.phase = PH_H2_ALL_RED_CLEAR;
        fsm.phaseStartMs = now;
      }
      break;
    case PH_H2_ALL_RED_CLEAR:
      if (elapsed >= ALL_RED_CLEAR_MS) {
        if (fsm.pendingAfterClear == TARGET_H1_GREEN && currentMode != MODE_ESTOP) {
          fsm.phase = PH_H1_GREEN;
        } else if (fsm.pendingAfterClear == TARGET_H2_GREEN && currentMode != MODE_ESTOP) {
          fsm.phase = PH_H2_GREEN;
        } else {
          fsm.phase = PH_ALL_RED;
        }
        fsm.phaseStartMs = now;
      }
      break;
    default:
      break;
  }
}

void runSafeFallback(unsigned long now) {
  // Simple safe alternating cycle when laptop/NodeMCU link is lost
  static unsigned long fallbackTimer = 0;
  static uint8_t step = 0;
  if (now - fallbackTimer >= 6000UL) {
    fallbackTimer = now;
    step = (step + 1) % 2;
    if (step == 0) {
      requestTarget(int1, TARGET_H1_GREEN, now);
      requestTarget(int2, TARGET_H1_GREEN, now);
    } else {
      requestTarget(int1, TARGET_H2_GREEN, now);
      requestTarget(int2, TARGET_H2_GREEN, now);
    }
  }
}

char headChar(TransitionPhase ph, bool isHead1) {
  if (isHead1) {
    if (ph == PH_H1_GREEN) return 'G';
    if (ph == PH_H1_YELLOW) return 'Y';
    return 'R';
  } else {
    if (ph == PH_H2_GREEN) return 'G';
    if (ph == PH_H2_YELLOW) return 'Y';
    return 'R';
  }
}

const char* modeName(OperatingMode m) {
  switch (m) {
    case MODE_MANUAL: return "MANUAL";
    case MODE_AI: return "AI";
    case MODE_ESTOP: return "ESTOP";
    case MODE_TEST: return "TEST";
    default: return "SAFE_FALLBACK";
  }
}

void emitState(unsigned long now) {
  char out[80];
  uint8_t wdOk = (now - lastValidCommMs <= WATCHDOG_TIMEOUT_MS) ? 1 : 0;
  if (currentMode == MODE_TEST && testLedIndex >= 0) {
    snprintf(out, sizeof(out), "STATE|TEST|T|T|T|T|%lu|%u", now, wdOk);
  } else {
    snprintf(
      out,
      sizeof(out),
      "STATE|%s|%c|%c|%c|%c|%lu|%u",
      modeName(currentMode),
      headChar(int1.phase, true),
      headChar(int1.phase, false),
      headChar(int2.phase, true),
      headChar(int2.phase, false),
      now,
      wdOk
    );
  }
  sendFramedLine(linkSerial, out);
}

TargetHead parseTarget(const char* tok, TargetHead currentVal) {
  if (strcmp(tok, "H1_GREEN") == 0) return TARGET_H1_GREEN;
  if (strcmp(tok, "H2_GREEN") == 0) return TARGET_H2_GREEN;
  if (strcmp(tok, "ALL_RED") == 0) return TARGET_ALL_RED;
  return currentVal;
}

void processLine(char* line) {
  unsigned long now = millis();
  char* star = strchr(line, '*');
  if (!star) return;
  *star = '\0';
  uint8_t expected = (uint8_t)strtol(star + 1, nullptr, 16);
  uint8_t actual = computeXor(line, strlen(line));
  if (expected != actual) {
    sendFramedLine(linkSerial, "ACK|0|ERR_CHECKSUM");
    return;
  }

  // Tokenize by '|'
  char* tokens[8];
  uint8_t count = 0;
  char* p = strtok(line, "|");
  while (p != nullptr && count < 8) {
    tokens[count++] = p;
    p = strtok(nullptr, "|");
  }
  if (count < 2) return;

  lastValidCommMs = now;

  if (strcmp(tokens[0], "PING") == 0) {
    char ack[32];
    snprintf(ack, sizeof(ack), "ACK|%s|PONG", tokens[1]);
    sendFramedLine(linkSerial, ack);
    return;
  }

  if (strcmp(tokens[0], "LED_TEST") == 0 && count >= 2) {
    int idx = atoi(tokens[1]);
    if (idx == -1) {
      testLedIndex = -1;
      currentMode = MODE_SAFE_FALLBACK;
      allLedsOff();
      applyIntersectionOutputs(0, int1.phase);
      applyIntersectionOutputs(6, int2.phase);
      sendFramedLine(linkSerial, "ACK|TEST|OFF");
    } else if (idx >= 0 && idx < 12) {
      currentMode = MODE_TEST;
      testLedIndex = idx;
      allLedsOff();
      digitalWrite(LED_PINS[idx], HIGH);
      char ack[32];
      snprintf(ack, sizeof(ack), "ACK|TEST|LED_%d", idx);
      sendFramedLine(linkSerial, ack);
    } else {
      sendFramedLine(linkSerial, "ACK|TEST|ERR_RANGE");
    }
    return;
  }

  if (strcmp(tokens[0], "CMD") == 0 && count >= 5) {
    const char* seq = tokens[1];
    const char* modeTok = tokens[2];
    testLedIndex = -1;

    if (strcmp(modeTok, "ESTOP") == 0) {
      currentMode = MODE_ESTOP;
      requestTarget(int1, TARGET_ALL_RED, now);
      requestTarget(int2, TARGET_ALL_RED, now);
      char ack[32];
      snprintf(ack, sizeof(ack), "ACK|%s|ESTOP_ACTIVE", seq);
      sendFramedLine(linkSerial, ack);
      return;
    }

    if (strcmp(modeTok, "MANUAL") == 0) {
      currentMode = MODE_MANUAL;
    } else if (strcmp(modeTok, "AI") == 0) {
      currentMode = MODE_AI;
    } else {
      char ack[32];
      snprintf(ack, sizeof(ack), "ACK|%s|ERR_MODE", seq);
      sendFramedLine(linkSerial, ack);
      return;
    }

    TargetHead req1 = parseTarget(tokens[3], int1.target);
    TargetHead req2 = parseTarget(tokens[4], int2.target);
    requestTarget(int1, req1, now);
    requestTarget(int2, req2, now);

    if (count >= 7) {
      unsigned long g1 = (unsigned long)atol(tokens[5]);
      unsigned long g2 = (unsigned long)atol(tokens[6]);
      if (g1 >= MIN_GREEN_MS && g1 <= MAX_GREEN_MS) int1.greenDurationMs = g1;
      if (g2 >= MIN_GREEN_MS && g2 <= MAX_GREEN_MS) int2.greenDurationMs = g2;
    }

    char ack[32];
    snprintf(ack, sizeof(ack), "ACK|%s|OK", seq);
    sendFramedLine(linkSerial, ack);
  }
}

void setup() {
  for (uint8_t i = 0; i < 12; i++) {
    pinMode(LED_PINS[i], OUTPUT);
    digitalWrite(LED_PINS[i], LOW);
  }

  Serial.begin(9600);
  linkSerial.begin(9600);

  unsigned long now = millis();
  int1.phaseStartMs = now;
  int2.phaseStartMs = now;
  lastValidCommMs = now;

  // Boot into safe ALL_RED state
  applyIntersectionOutputs(0, PH_ALL_RED);
  applyIntersectionOutputs(6, PH_ALL_RED);
  Serial.println(F("GreenWave Uno Safety Controller Ready (A0=RX, A1=TX, LEDs=D2..D13)"));
}

void loop() {
  unsigned long now = millis();

  // Read incoming SoftwareSerial bytes from NodeMCU
  while (linkSerial.available() > 0) {
    char c = (char)linkSerial.read();
    if (c == '\n' || c == '\r') {
      if (rxPos > 0) {
        rxBuf[rxPos] = '\0';
        processLine(rxBuf);
        rxPos = 0;
      }
    } else if (rxPos < RX_BUF_SIZE - 1) {
      rxBuf[rxPos++] = c;
    }
  }

  // Watchdog check: revert to safe fallback if link drops during AI or MANUAL
  if ((currentMode == MODE_AI || currentMode == MODE_MANUAL) &&
      (now - lastValidCommMs > WATCHDOG_TIMEOUT_MS)) {
    currentMode = MODE_SAFE_FALLBACK;
  }

  if (currentMode == MODE_SAFE_FALLBACK) {
    runSafeFallback(now);
  }

  if (currentMode != MODE_TEST) {
    updateFsm(int1, now);
    updateFsm(int2, now);
    applyIntersectionOutputs(0, int1.phase);
    applyIntersectionOutputs(6, int2.phase);
  }

  if (now - lastTelemetryMs >= TELEMETRY_INTERVAL_MS) {
    lastTelemetryMs = now;
    emitState(now);
  }
}


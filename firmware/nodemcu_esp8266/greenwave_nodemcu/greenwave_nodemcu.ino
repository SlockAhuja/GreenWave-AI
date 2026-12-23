/*
 * GreenWave AI — NodeMCU ESP8266 Wi-Fi & Serial Bridge Firmware
 *
 * Wiring to Arduino Uno:
 *   NodeMCU D1 (GPIO5, TX) -> Arduino Uno A0 (SoftwareSerial RX)
 *   Arduino Uno A1 (TX)    -> Voltage Divider -> NodeMCU D2 (GPIO4, RX)
 *   Common GND required. Do NOT connect 5V pins together.
 *
 * HTTP API (Port 80):
 *   GET  /status          -> JSON with Wi-Fi RSSI, Arduino serial link status, last STATE
 *   POST /command         -> ?mode=AI|MANUAL|ESTOP&i1=H1_GREEN|H2_GREEN|ALL_RED&i2=...&g1=8000&g2=8000
 *   POST /emergency_stop  -> Immediately sends ESTOP to Arduino Uno
 *   POST /led_test        -> ?led=0..11 (or -1 to exit test)
 */

#include <ESP8266WiFi.h>
#include <ESP8266WebServer.h>
#include <SoftwareSerial.h>
#include "secrets.h"

// NodeMCU pins: D2 (GPIO4) = RX, D1 (GPIO5) = TX
static const uint8_t UNO_RX_PIN = D2;
static const uint8_t UNO_TX_PIN = D1;
SoftwareSerial unoSerial(UNO_RX_PIN, UNO_TX_PIN);

ESP8266WebServer server(80);

unsigned long seqCounter = 1;
unsigned long lastUnoRxMs = 0;
unsigned long lastPingMs = 0;
String lastUnoState = "NONE";
String lastUnoAck = "NONE";

char unoBuf[96];
uint8_t unoBufPos = 0;

uint8_t computeXor(const String& s) {
  uint8_t x = 0;
  for (size_t i = 0; i < s.length(); i++) {
    x ^= (uint8_t)s[i];
  }
  return x;
}

void sendToUno(const String& payload) {
  uint8_t cs = computeXor(payload);
  String hexCs = String(cs, HEX);
  hexCs.toUpperCase();
  if (hexCs.length() < 2) hexCs = "0" + hexCs;
  unoSerial.print(payload);
  unoSerial.print('*');
  unoSerial.println(hexCs);
}

void handleUnoLine(const String& raw) {
  int starIdx = raw.indexOf('*');
  if (starIdx <= 0) return;
  String body = raw.substring(0, starIdx);
  String csHex = raw.substring(starIdx + 1);
  csHex.trim();
  uint8_t expected = (uint8_t)strtol(csHex.c_str(), nullptr, 16);
  if (expected != computeXor(body)) return;

  lastUnoRxMs = millis();
  if (body.startsWith("STATE|")) {
    lastUnoState = body;
  } else if (body.startsWith("ACK|")) {
    lastUnoAck = body;
  }
}

void addCorsHeaders() {
  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.sendHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  server.sendHeader("Access-Control-Allow-Headers", "Content-Type");
}

void handleStatus() {
  addCorsHeaders();
  bool unoConnected = (lastUnoRxMs > 0) && (millis() - lastUnoRxMs < 5000UL);
  String json = "{";
  json += "\"wifi_connected\":" + String(WiFi.status() == WL_CONNECTED ? "true" : "false") + ",";
  json += "\"ip\":\"" + WiFi.localIP().toString() + "\",";
  json += "\"rssi\":" + String(WiFi.RSSI()) + ",";
  json += "\"arduino_connected\":" + String(unoConnected ? "true" : "false") + ",";
  json += "\"last_uno_rx_age_ms\":" + String(lastUnoRxMs > 0 ? (millis() - lastUnoRxMs) : 999999) + ",";
  json += "\"last_state\":\"" + lastUnoState + "\",";
  json += "\"last_ack\":\"" + lastUnoAck + "\"";
  json += "}";
  server.send(200, "application/json", json);
}

void handleCommand() {
  addCorsHeaders();
  String mode = server.hasArg("mode") ? server.arg("mode") : "AI";
  String i1   = server.hasArg("i1")   ? server.arg("i1")   : "ALL_RED";
  String i2   = server.hasArg("i2")   ? server.arg("i2")   : "ALL_RED";
  String g1   = server.hasArg("g1")   ? server.arg("g1")   : "8000";
  String g2   = server.hasArg("g2")   ? server.arg("g2")   : "8000";

  String payload = "CMD|" + String(seqCounter++) + "|" + mode + "|" + i1 + "|" + i2 + "|" + g1 + "|" + g2;
  sendToUno(payload);
  server.send(200, "application/json", "{\"sent\":\"" + payload + "\"}");
}

void handleEmergencyStop() {
  addCorsHeaders();
  String payload = "CMD|" + String(seqCounter++) + "|ESTOP|ALL_RED|ALL_RED|0|0";
  sendToUno(payload);
  server.send(200, "application/json", "{\"status\":\"ESTOP_SENT\"}");
}

void handleLedTest() {
  addCorsHeaders();
  String led = server.hasArg("led") ? server.arg("led") : "-1";
  String payload = "LED_TEST|" + led;
  sendToUno(payload);
  server.send(200, "application/json", "{\"sent\":\"" + payload + "\"}");
}

void setup() {
  Serial.begin(115200);
  unoSerial.begin(9600);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("\nConnecting to Wi-Fi");
  unsigned long startWait = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - startWait < 20000UL) {
    delay(400);
    Serial.print(".");
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("\nNodeMCU Connected! IP: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("\nWi-Fi connection timeout; retrying in loop.");
  }

  server.on("/status", HTTP_GET, handleStatus);
  server.on("/command", HTTP_POST, handleCommand);
  server.on("/emergency_stop", HTTP_POST, handleEmergencyStop);
  server.on("/led_test", HTTP_POST, handleLedTest);
  server.onNotFound([]() {
    if (server.method() == HTTP_OPTIONS) {
      addCorsHeaders();
      server.send(204);
    } else {
      server.send(404, "application/json", "{\"error\":\"Not found\"}");
    }
  });
  server.begin();
}

void loop() {
  server.handleClient();

  while (unoSerial.available() > 0) {
    char c = (char)unoSerial.read();
    if (c == '\n' || c == '\r') {
      if (unoBufPos > 0) {
        unoBuf[unoBufPos] = '\0';
        handleUnoLine(String(unoBuf));
        unoBufPos = 0;
      }
    } else if (unoBufPos < sizeof(unoBuf) - 1) {
      unoBuf[unoBufPos++] = c;
    }
  }

  unsigned long now = millis();
  if (now - lastPingMs >= 2000UL) {
    lastPingMs = now;
    sendToUno("PING|" + String(seqCounter++));
  }
}


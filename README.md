# FuzzyFrontEnd – Treningsdukke Dashboard

Sanntids dashboard for visualisering av hall-effect sensor (A0) og potensometere (A1, A2) koblet til en Arduino via USB.

---

## Krav – installer dette først

### 1. Node.js
Last ned og installer Node.js (versjon 18 eller nyere):
https://nodejs.org

Verifiser installasjonen:
```bash
node -v
npm -v
```

### 2. Arduino IDE
Last ned og installer Arduino IDE for å laste opp kode til Arduinoen:
https://www.arduino.cc/en/software

---

## Første gangs oppsett

### Steg 1 – Last ned prosjektet
```bash
git clone https://github.com/AstridLuras/FuzzyFrontEnd.git
cd FuzzyFrontEnd
```

### Steg 2 – Installer avhengigheter
```bash
npm install
```

### Steg 3 – Last opp Arduino-kode
1. Åpne Arduino IDE
2. Åpne filen `Hall_plus_Pot_kode/Hall_plus_Pot_kode.ino`
3. Koble Arduinoen til PC via USB
4. Velg riktig port under **Tools → Port** (f.eks. `COM3`, `COM5`)
5. Klikk **Upload**

### Steg 4 – Sett riktig COM-port i server.js
Åpne `server.js` og endre linje 14 til porten Arduino er koblet til:
```js
const ARDUINO_PORT = 'COM6'; // Bytt til din port, f.eks. 'COM3'
```

Finn riktig port i Arduino IDE under **Tools → Port**, eller i Windows Enhetsbehandling under **Porter (COM & LPT)**.

### Steg 5 – Start serveren
```bash
node server.js
```

Du skal se:
```
✅ Server kjører!
👉 Live:   http://localhost:3000/index.html
👉 Replay: http://localhost:3000/replay.html
✅ Arduino koblet til på COM6
```

### Steg 6 – Åpne dashboardet
Åpne en nettleser og gå til:

| Side | URL |
|------|-----|
| Live dashboard | http://localhost:3000/index.html |
| Analysevisning | http://localhost:3000/analyse.html |

---

## Kjøre programmet etter første gangs oppsett

```bash
cd FuzzyFrontEnd
node server.js
```

Åpne deretter http://localhost:3000/index.html i nettleseren.

---

## Oppkobling – sensorer til Arduino

| Sensor | Signal | Arduino-pin |
|--------|--------|-------------|
| Hall-effect sensor | Signal | A0 |
| Potensometer 1 | Viper | A1 |
| Potensometer 2 | Viper | A2 |

Alle sensorer kobles til **5V** og **GND** i tillegg til signalpinnen.

---

## Feilsøking

**"Arduino-feil" i terminalen**
- Sjekk at COM-porten i `server.js` stemmer med den Arduino er koblet til
- Sjekk at ingen andre programmer (f.eks. Arduino IDE Serial Monitor) bruker porten samtidig

**Nettleseren viser "Simulert data"**
- Serveren er ikke koblet til Arduino – sjekk terminalen for feilmeldinger
- Prøv å koble til Arduino-kabelen på nytt og restart serveren

**`npm install` feiler**
- Sjekk at Node.js er installert korrekt med `node -v`
- Prøv `npm install --force`

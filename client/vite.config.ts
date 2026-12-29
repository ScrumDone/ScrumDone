import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Testy liczą daty w strefie polskiej – ten sam wynik na komputerze dewelopera i na serwerze CI (który działa w UTC).
// Ustawione tutaj, bo procesy z testami dziedziczą zmienne środowiskowe od tego procesu.
process.env.TZ = "Europe/Warsaw";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 3000,
    host: "localhost",
  },
  test: {
    // Przeglądarka symulowana w Node – testy nie potrzebują Chrome'a ani działającego API.
    environment: "jsdom",
    // Strona testowa „stoi” pod tym samym adresem co podstawione API – bez tego jsdom robi zapytania CORS (OPTIONS)
    // przy wysyłaniu plików przez XMLHttpRequest, a CORS to sprawa serwera, nie tych testów.
    environmentOptions: { jsdom: { url: "http://api.test/" } },
    setupFiles: ["./src/test/setup.ts"],
    // Adres, pod którym MSW podstawia API (aplikacja czyta go z VITE_API_URL).
    env: { VITE_API_URL: "http://api.test" },
    css: false,
  },
});

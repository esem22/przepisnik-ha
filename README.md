# Przepisnik HA 0.1.1

Lokalny, polskojęzyczny podgląd książki przepisów w Home Assistant. Przepisnik na komputerze pozostaje źródłem danych i jedynym miejscem edycji.

## Instalacja przez Marketplace (HA 2026.11+)

1. Otwórz **Marketplace** w ustawieniach Home Assistant (lub przejdź pod adres `/marketplace`).
2. Wybierz **Dodaj z linku** (Add from link).
3. Wklej adres: `https://github.com/esem22/przepisnik-ha`. Jeżeli pojawi się wybór typu, wybierz **Integracja** (Integration).
4. Dodaj repozytorium i zainstaluj **Przepisnik HA**.
5. Uruchom ponownie Home Assistant.
6. W **Ustawienia → Urządzenia i usługi → Dodaj integrację** wyszukaj „Przepisnik HA”.
7. Po dodaniu integracji otwórz **Przepisy** w lewym menu i wybierz **Importuj JSON**.

Aktualizacje integracji można pobierać z tego samego repozytorium przez Marketplace. Po aktualizacji uruchom ponownie HA i odśwież przeglądarkę lub aplikację.

## Instalacja testowa (bez Marketplace)

1. Rozpakuj archiwum ZIP na komputerze.
2. Skopiuj folder `custom_components/przepisnik` do folderu `custom_components` w katalogu konfiguracji Home Assistant (zazwyczaj `/config`). Utwórz folder `custom_components`, jeżeli go nie ma. Możesz użyć Samba Share lub innej metody dostępu do plików HA.
3. Upewnij się, że plik manifestu znajduje się bezpośrednio w `/config/custom_components/przepisnik/manifest.json`, a nie w dodatkowym podfolderze.
4. Uruchom ponownie Home Assistant.
5. Otwórz **Ustawienia → Urządzenia i usługi → Dodaj integrację**. Wyszukaj „Przepisnik HA” i dodaj integrację.
6. W menu po lewej pojawi się pozycja **Przepisy** z ikoną otwartej książki. Jeżeli nie pojawi się od razu, odśwież przeglądarkę lub aplikację.
7. Otwórz Przepisy, wybierz **Importuj JSON**, wskaż kopię z lokalnego Przepisnika i zatwierdź.

Nie trzeba modyfikować `configuration.yaml`, konfigurować YAML panelu ani tworzyć encji.

## Zasady importu

- Obsługiwany format: kompletna kopia JSON Przepisnika, `version: 1`, zawierająca tablicę `recipes`.
- Limit importu: 40 MiB.
- Import jest dostępny wyłącznie dla administratorów HA. Można wybrać plik lokalny lub pobrać go z publicznego repozytorium GitHub.
- Każdy udany import **zastępuje całą książkę przepisów w HA**. Przed zapisem wyświetlane jest potwierdzenie. Nie ma połączenia zwrotnego z Przepisnikiem na komputerze.
- Nieprawidłowa kopia zostaje odrzucona; dotychczasowe dane pozostają. Przepisnik przechowuje tylko dane potrzebne do podglądu, nie szablony wydruku i ustawienia aplikacji źródłowej.
- Dane są zapisywane lokalnie przez mechanizm Storage HA. Nie są udostępniane jako publiczny plik w `/local`.
- Dane pozostają po restarcie i po wyładowaniu integracji. Nie usuwaj ręcznie pliku HA `.storage/przepisnik.recipes`, jeżeli chcesz je zachować.
- Podgląd zdjęć obsługuje osadzone w kopii pliki graficzne raster (PNG, JPEG, WebP, GIF, BMP, AVIF) jako data URI. Zewnętrzne adresy zdjęć nie są automatycznie pobierane.

## Import z GitHuba (od wersji 0.1.1)

1. Wyeksportuj kopię JSON z lokalnego Przepisnika.
2. Umieść kopię w **publicznym** repozytorium GitHub (może to być inne repozytorium niż kod integracji). Pamiętaj, że publiczne pliki są widoczne dla wszystkich — nie publikuj prywatnych danych.
3. Otwórz plik na GitHubie i skopiuj adres strony pliku (np. `https://github.com/wlasciciel/repo/blob/main/przepisy.json`) lub jego adres **Raw**.
4. W HA otwórz **Przepisy → Importuj z GitHuba**, wklej adres i kliknij **Pobierz plik**.
5. Sprawdź liczbę odczytanych przepisów i zatwierdź zastąpienie dotychczasowej listy.
6. Adres ostatniego udanego importu jest zapamiętany. Przy kolejnym imporcie możesz ponownie pobrać aktualną wersję tego samego pliku.

Home Assistant pobiera dane bezpośrednio z GitHuba (HTTPS, wyłącznie domena raw.githubusercontent.com). Link nie wymaga tokena. Prywatne repozytoria, linki do archiwów ZIP oraz przekierowania na zewnętrzne serwery nie są obsługiwane. Import jest ręczny — brak automatycznej synchronizacji.

## Podgląd

- Lista alfabetyczna, wyszukiwarka nazwy/kategorii/tagów.
- Filtr kategorii, podkategorii i ulubionych.
- Ikony kategorii z kopii źródłowej.
- Oddzielne sekcje składników i przygotowania. Grupy składników oraz grupy etapów podkreślone nagłówkami.
- Ilość porcji, czas, parametry kroków robota kuchennego (czas, temperatura, obroty i obroty wsteczne), opis, uwagi, źródło, zdjęcie osadzone.
- Układ na szerokim ekranie oraz osobna lista i czytnik na telefonie.
- Brak edycji, dodawania pojedynczych przepisów, usuwania oraz zmian ulubionych w HA.

## Repozytorium GitHub

Adres: https://github.com/esem22/przepisnik-ha

Do głównego katalogu repozytorium należy wgrać zawartość rozpakowanej paczki, tak aby plik `hacs.json`, `README.md` oraz katalog `custom_components` znajdowały się bezpośrednio w katalogu głównym. Repozytorium musi mieć dostęp publiczny, aby było dostępne przez Marketplace. Jeżeli używasz wydań, publikuj wydania GitHub z numerem odpowiadającym wersji z manifestu, np. `v0.1.1`.

Nie umieszczaj prywatnych przepisów ani poufnych danych na publicznym GitHubie. Pliki, których nie chcesz publikować, importuj lokalnie w HA.

## Testy

Przetestowano parser, obsługę adresów oraz symulowane pobieranie plików z GitHuba, a także składnię Python i JavaScript. Pakiet nie został uruchomiony na rzeczywistym serwerze Home Assistant; wersja przewidziana dla HA 2026.11+.

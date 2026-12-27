# Przepisnik HA 0.1.0

Lokalny, polskojęzyczny podgląd książki przepisów w Home Assistant. Przepisnik na komputerze pozostaje źródłem danych i jedynym miejscem edycji.

## Instalacja przez HACS

1. Otwórz HACS w Home Assistant.
2. W menu z trzema kropkami wejdź w **Niestandardowe repozytoria** (Custom repositories).
3. Wklej adres: `https://github.com/esem22/przepisnik-ha`, a jako kategorię wybierz **Integracja** (Integration).
4. Dodaj repozytorium i pobierz **Przepisnik HA**.
5. Uruchom ponownie Home Assistant.
6. W **Ustawienia → Urządzenia i usługi → Dodaj integrację** wyszukaj „Przepisnik HA”.
7. Po dodaniu integracji otwórz **Przepisy** w lewym menu i wybierz **Importuj JSON**.

Aktualizacje integracji można pobierać z tego samego repozytorium przez HACS.

## Instalacja testowa (bez HACS)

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
- Import jest dostępny wyłącznie dla administratorów HA.
- Każdy udany import **zastępuje całą książkę przepisów w HA**. Przed zapisem wyświetlane jest potwierdzenie. Nie ma połączenia zwrotnego z Przepisnikiem na komputerze.
- Nieprawidłowa kopia zostaje odrzucona; dotychczasowe dane pozostają. Przepisnik przechowuje tylko dane potrzebne do podglądu, nie szablony wydruku i ustawienia aplikacji źródłowej.
- Dane są zapisywane lokalnie przez mechanizm Storage HA. Nie są udostępniane jako publiczny plik w `/local`.
- Dane pozostają po restarcie i po wyładowaniu integracji. Nie usuwaj ręcznie pliku HA `.storage/przepisnik.recipes`, jeżeli chcesz je zachować.
- Podgląd zdjęć obsługuje osadzone w kopii pliki graficzne raster (PNG, JPEG, WebP, GIF, BMP, AVIF) jako data URI. Zewnętrzne adresy zdjęć nie są automatycznie pobierane.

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

Do głównego katalogu repozytorium należy wgrać zawartość rozpakowanej paczki, tak aby plik `hacs.json`, `README.md` oraz katalog `custom_components` znajdowały się bezpośrednio w katalogu głównym. Repozytorium musi mieć dostęp publiczny, aby było dostępne przez HACS. Jeżeli używasz wydań, publikuj wydania GitHub z numerem odpowiadającym wersji z manifestu, np. `v0.1.0`.

Nie umieszczaj na GitHubie osobistej kopii przepisów JSON. Importuje się ją wyłącznie w HA przez panel Przepisy.

## Testy

Przetestowano parser i zgodność struktury kopii JSON oraz składnię Python i JavaScript. Pakiet nie został uruchomiony na rzeczywistym serwerze Home Assistant; jest pierwszym wydaniem testowym przewidzianym dla HA 2026.11.

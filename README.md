# FA Network – Private Family Club

Strona: https://www.familyadventure.site/network

## Struktura
- `site/` – pliki strony (to trafia na serwer)
  - `index.html` – wyszukiwarka, zakładki Oferuję / Szukam, dodawanie wpisu
  - `bg.jpg` – tło z górami
- `.github/workflows/deploy.yml` – automatyczne wdrożenie przez FTP

## Wdrożenie
Każdy push na `main`, który zmienia `site/`, wysyła stronę na serwer.
Można też uruchomić ręcznie: Actions → „Wdrożenie na serwer (FTP)” → Run workflow.

Wymagane sekrety (Settings → Secrets and variables → Actions):

| Sekret | Przykład |
|---|---|
| `FTP_SERVER` | serwer FTP z panelu Cyberfolks (ten sam co dla sweesound.com) |
| `FTP_USERNAME` | login FTP |
| `FTP_PASSWORD` | hasło FTP |
| `FTP_DIR` | opcjonalnie; pomiń, jeśli konto FTP ma katalog domowy ustawiony na folder `network` |

Jeśli serwer nie obsługuje FTPS, zmień w workflow `protocol: ftps` na `protocol: ftp`.

## Wersje
Każda wersja dostaje tag `vX.Y` (np. `v0.1`). Na serwerze jest zawsze ostatnia wersja z `main`.

## Stan prototypu (v0.1)
- Dane w wyszukiwarce są przykładowe.
- Wpisy dodane przez formularz zapisują się tylko w przeglądarce osoby, która je dodała.
  Do wspólnej bazy wpisów potrzebny będzie backend (np. PHP + MySQL na tym samym serwerze).

// Voeg nieuwe foto’s toe met dezelfde structuur. Meerdere foto’s per minuut zijn toegestaan.
// Tijden uit editie 5 zijn reconstructie-ankers, geen geverifieerde EXIF-tijden.
const PHOTO_ARCHIVE = [
  {
    "id": "drive-slow:1",
    "time": "18:24",
    "source": "geschat",
    "location": "Chocolatier bij Café Loma / Koestraat",
    "path": "fotos/drive slow/foto-Drive Slow1 groot.jpeg"
  },
  {
    "id": "drive-slow:2",
    "time": "18:37",
    "source": "editie-5",
    "location": "A.S.Adventure, Zonnestraat 6",
    "path": "fotos/drive slow/foto-Drive Slow2 groot.jpeg"
  },
  {
    "id": "drive-slow:3",
    "time": "18:39",
    "source": "geschat",
    "location": "Oude Houtlei / tramhalte",
    "path": "fotos/drive slow/foto-Drive Slow3 groot.jpeg"
  },
  {
    "id": "drive-slow:4",
    "time": "18:46",
    "source": "geschat",
    "location": "Veldstraat",
    "path": "fotos/drive slow/foto-Drive Slow4 groot.jpeg"
  },
  {
    "id": "drive-slow:5",
    "time": "18:50",
    "source": "geschat",
    "location": "Fnac, Veldstraat 47B",
    "path": "fotos/drive slow/foto-Drive Slow5 groot.jpeg"
  },
  {
    "id": "drive-slow:6",
    "time": "18:56",
    "source": "geschat",
    "location": "OKay, centrum Gent (filiaal te bevestigen)",
    "path": "fotos/drive slow/foto-Drive Slow6 groot.jpeg"
  },
  {
    "id": "drive-slow:7",
    "time": "19:03",
    "source": "geschat",
    "location": "Chocolatier bij Café Loma / Koestraat",
    "path": "fotos/drive slow/foto-Drive Slow7 groot.jpeg"
  },
  {
    "id": "20201203:1",
    "time": "08:54",
    "source": "editie-5",
    "location": "Carrefour / Gruuthuusestraat",
    "path": "fotos/20201203/foto-202012031 groot.jpeg"
  },
  {
    "id": "20201203:2",
    "time": "14:00",
    "source": "opgegeven-bij-benadering",
    "location": "Komono, Hoornstraat 6",
    "path": "fotos/20201203/foto-202012032 groot.jpeg"
  },
  {
    "id": "20201203:3",
    "time": "08:57",
    "source": "editie-5",
    "location": "Alexianenplein",
    "path": "fotos/20201203/foto-202012033 groot.jpeg"
  },
  {
    "id": "20201203:4",
    "time": "16:00",
    "source": "opgegeven-bij-benadering",
    "location": "INNO, Veldstraat 86",
    "path": "fotos/20201203/foto-202012034 groot.jpeg"
  },
  {
    "id": "20201203:5",
    "time": "18:00",
    "source": "opgegeven-bij-benadering",
    "location": "A.S.Adventure, Zonnestraat 6",
    "path": "fotos/20201203/foto-202012035 groot.jpeg"
  },
  {
    "id": "korgis:1",
    "time": "10:00",
    "source": "geschat",
    "location": "Kruidvat / Game Center, Korenmarkt",
    "path": "fotos/Everybody's Got to Learn Sometime/foto-Everybody's Got to Learn Sometime1 groot.jpeg"
  },
  {
    "id": "korgis:2",
    "time": "10:02",
    "source": "geschat",
    "location": "Kruidvat / Game Center, Korenmarkt",
    "path": "fotos/Everybody's Got to Learn Sometime/foto-Everybody's Got to Learn Sometime2 groot.jpeg"
  },
  {
    "id": "korgis:3",
    "time": "10:04",
    "source": "geschat",
    "location": "Kruidvat / Game Center, Korenmarkt",
    "path": "fotos/Everybody's Got to Learn Sometime/foto-Everybody's Got to Learn Sometime3 groot.jpeg"
  },
  {
    "id": "korgis:4",
    "time": "10:20",
    "source": "geschat",
    "location": "'t Dreupelkot, Groentenmarkt 12",
    "path": "fotos/Everybody's Got to Learn Sometime/foto-Everybody's Got to Learn Sometime4 groot.jpeg"
  },
  {
    "id": "korgis:5",
    "time": "10:30",
    "source": "geschat",
    "location": "Starbucks, Korenmarkt 4",
    "path": "fotos/Everybody's Got to Learn Sometime/foto-Everybody's Got to Learn Sometime5 groot.jpeg"
  },
  {
    "id": "korgis:6",
    "time": "10:45",
    "source": "geschat",
    "location": "Stadshal / Schaapstal",
    "path": "fotos/Everybody's Got to Learn Sometime/foto-Everybody's Got to Learn Sometime6 groot.jpeg"
  },
  {
    "id": "korgis:7",
    "time": "10:50",
    "source": "geschat",
    "location": "Stadshal / Schaapstal",
    "path": "fotos/Everybody's Got to Learn Sometime/foto-Everybody's Got to Learn Sometime7 groot.jpeg"
  },
  {
    "id": "korgis:8",
    "time": "10:55",
    "source": "geschat",
    "location": "Stadshal / Schaapstal",
    "path": "fotos/Everybody's Got to Learn Sometime/foto-Everybody's Got to Learn Sometime8 groot.jpeg"
  },
  {
    "id": "korgis:9",
    "time": "11:05",
    "source": "geschat",
    "location": "Sint-Baafskathedraal",
    "path": "fotos/Everybody's Got to Learn Sometime/foto-Everybody's Got to Learn Sometime9 groot.jpeg"
  },
  {
    "id": "outside:1",
    "time": "16:05",
    "source": "editie-5",
    "location": "Kruidvat, Veldstraat 76",
    "path": "fotos/Freddie Gibbs - Outside/foto-Freddie Gibbs - Outside1 groot.jpeg"
  },
  {
    "id": "outside:2",
    "time": "16:08",
    "source": "geschat",
    "location": "Veldstraat, richting vanHaren",
    "path": "fotos/Freddie Gibbs - Outside/foto-Freddie Gibbs - Outside2 groot.jpeg"
  },
  {
    "id": "outside:3",
    "time": "16:13",
    "source": "geschat",
    "location": "Mango, Veldstraat",
    "path": "fotos/Freddie Gibbs - Outside/foto-Freddie Gibbs - Outside3 groot.jpeg"
  },
  {
    "id": "outside:4",
    "time": "16:17",
    "source": "geschat",
    "location": "Mango, Veldstraat",
    "path": "fotos/Freddie Gibbs - Outside/foto-Freddie Gibbs - Outside4 groot.jpeg"
  },
  {
    "id": "outside:5",
    "time": "16:20",
    "source": "editie-5",
    "location": "Mango, Veldstraat",
    "path": "fotos/Freddie Gibbs - Outside/foto-Freddie Gibbs - Outside5 groot.jpeg"
  },
  {
    "id": "outside:6",
    "time": "16:35",
    "source": "geschat",
    "location": "Indian Curry House, Sint-Michielsstraat 8",
    "path": "fotos/Freddie Gibbs - Outside/foto-Freddie Gibbs - Outside6 groot.jpeg"
  },
  {
    "id": "outside:7",
    "time": "16:45",
    "source": "geschat",
    "location": "CM-kantoor nabij Gruuthuusestraat (te bevestigen)",
    "path": "fotos/Freddie Gibbs - Outside/foto-Freddie Gibbs - Outside7 groot.jpeg"
  },
  {
    "id": "outside:8",
    "time": "16:55",
    "source": "geschat",
    "location": "De Slegte, Voldersstraat 7",
    "path": "fotos/Freddie Gibbs - Outside/foto-Freddie Gibbs - Outside8 groot.jpeg"
  },
  {
    "id": "outside:9",
    "time": "17:00",
    "source": "geschat",
    "location": "De Slegte, Voldersstraat 7",
    "path": "fotos/Freddie Gibbs - Outside/foto-Freddie Gibbs - Outside9 groot.jpeg"
  },
  {
    "id": "outside:10",
    "time": "17:10",
    "source": "geschat",
    "location": "Wafelkraam / MediaMarkt, winkelstraat (te bevestigen)",
    "path": "fotos/Freddie Gibbs - Outside/foto-Freddie Gibbs - Outside10 groot.jpeg"
  },
  {
    "id": "no-use:1",
    "time": "12:00",
    "source": "geschat",
    "location": "Center Parcs Park De Haan",
    "path": "fotos/It Ain't No Use/foto-It Ain't No Use1 groot.jpeg"
  },
  {
    "id": "no-use:2",
    "time": "13:30",
    "source": "geschat",
    "location": "OMA / dok (herkenningspunt te bevestigen)",
    "path": "fotos/It Ain't No Use/foto-It Ain't No Use2 groot.jpeg"
  },
  {
    "id": "no-use:3",
    "time": "14:30",
    "source": "geschat",
    "location": "De Slijper (locatie nog te bevestigen, voorlopige pin centrum)",
    "path": "fotos/It Ain't No Use/foto-It Ain't No Use3 groot.jpeg"
  },
  {
    "id": "no-use:4",
    "time": "15:00",
    "source": "geschat",
    "location": "Frans Ackermanstraat, Gent",
    "path": "fotos/It Ain't No Use/foto-It Ain't No Use4 groot.jpeg"
  },
  {
    "id": "no-use:5",
    "time": "15:49",
    "source": "geschat",
    "location": "Alexianenplein",
    "path": "fotos/It Ain't No Use/foto-It Ain't No Use5 groot.jpeg"
  },
  {
    "id": "no-use:6",
    "time": "15:52",
    "source": "geschat",
    "location": "Alexianenplein",
    "path": "fotos/It Ain't No Use/foto-It Ain't No Use6 groot.jpeg"
  },
  {
    "id": "no-use:7",
    "time": "15:55",
    "source": "geschat",
    "location": "Watergraafstraat / galerie (te bevestigen)",
    "path": "fotos/It Ain't No Use/foto-It Ain't No Use7 groot.jpeg"
  },
  {
    "id": "no-use:8",
    "time": "16:03",
    "source": "editie-5",
    "location": "Watergraafstraat / galerie (te bevestigen)",
    "path": "fotos/It Ain't No Use/foto-It Ain't No Use8 groot.jpeg"
  },
  {
    "id": "no-use:9",
    "time": "10:52",
    "source": "editie-5",
    "location": "CM-kantoor nabij Gruuthuusestraat (te bevestigen)",
    "path": "fotos/It Ain't No Use/foto-It Ain't No Use9 groot.jpeg"
  },
  {
    "id": "no-use:10",
    "time": "16:07",
    "source": "editie-5",
    "location": "CM-kantoor nabij Gruuthuusestraat (te bevestigen)",
    "path": "fotos/It Ain't No Use/foto-It Ain't No Use10 groot.jpeg"
  },
  {
    "id": "no-use:11",
    "time": "19:50",
    "source": "editie-5",
    "location": "Station Blankenberge",
    "path": "fotos/It Ain't No Use/foto-It Ain't No Use11 groot.jpeg"
  },
  {
    "id": "all-falls-down:1",
    "time": "16:00",
    "source": "opgegeven-bij-benadering",
    "location": "Sint-Michielsbrug, westelijke zijde richting Gruuthuusestraat",
    "path": "fotos/All Falls Down/foto-All Falls Down1 groot.jpeg"
  },
  {
    "id": "all-falls-down:2",
    "time": "16:01",
    "source": "geschat",
    "location": "Sint-Michielsbrug, westelijke zijde richting Gruuthuusestraat",
    "path": "fotos/All Falls Down/foto-All Falls Down2 groot.jpeg"
  },
  {
    "id": "all-falls-down:3",
    "time": "17:35",
    "source": "editie-5",
    "location": "Sint-Michielsbrug, westelijke zijde richting Gruuthuusestraat",
    "path": "fotos/All Falls Down/foto-All Falls Down3 groot.jpeg"
  },
  {
    "id": "all-falls-down:4",
    "time": "13:04",
    "source": "editie-5",
    "location": "Albert Heijn, Korenmarkt 16",
    "path": "fotos/All Falls Down/foto-All Falls Down4 groot.jpeg"
  },
  {
    "id": "all-falls-down:5",
    "time": "17:05",
    "source": "editie-5",
    "location": "Sint-Michielsbrug",
    "path": "fotos/All Falls Down/foto-All Falls Down5 groot.jpeg"
  },
  {
    "id": "all-falls-down:6",
    "time": "17:12",
    "source": "geschat",
    "location": "Rituals, centrum Gent",
    "path": "fotos/All Falls Down/foto-All Falls Down6 groot.jpeg"
  },
  {
    "id": "all-falls-down:7",
    "time": "17:20",
    "source": "geschat",
    "location": "Veldstraat",
    "path": "fotos/All Falls Down/foto-All Falls Down7 groot.jpeg"
  },
  {
    "id": "all-falls-down:8",
    "time": "17:30",
    "source": "geschat",
    "location": "Nodenaysteeg / Belgian Chocolate Workshop",
    "path": "fotos/All Falls Down/foto-All Falls Down8 groot.jpeg"
  },
  {
    "id": "all-falls-down:9",
    "time": "13:05",
    "source": "editie-5",
    "location": "Nodenaysteeg / Belgian Chocolate Workshop",
    "path": "fotos/All Falls Down/foto-All Falls Down9 groot.jpeg"
  }
];

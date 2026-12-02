# Estud-IA · Mapa de estudiantes por comuna

Mapa interactivo de la residencia de los estudiantes de Estud-IA por comuna y corregimiento de Medellín.
Sitio estático (HTML + [d3](https://d3js.org) v7), sin compilación: Vercel lo publica tal cual.

## Qué muestra
- Mapa coroplético de las 16 comunas y 5 corregimientos (cantidad de estudiantes).
- Ficha de la zona elegida: línea de formación, sexo, edad, estrato, nivel educativo y condiciones de inscripción.
- Ranking de zonas y barrios con más estudiantes.
- Filtros por capa, línea y comuna. La vista queda en la URL (`#capa=C2&comuna=14`) para compartirla.

## Estructura
```
index.html            página
assets/app.js         dibujo del mapa, la ficha y las tablas
assets/dash-lite.js   carga de datos y filtros
assets/d3.min.js      d3 v7.9 (copia local)
data/conteos.csv      estudiantes por comuna, capa y línea
data/perfil.csv       perfil agregado por comuna, capa y línea
data/barrios.csv      estudiantes por barrio
data/comunas.geojson  límites de comunas y corregimientos
scripts/agregar.py    genera los archivos de data/ desde el Excel de caracterización
```

## Actualizar los datos
El Excel de caracterización **no se sube al repositorio** (contiene datos personales; `.gitignore` lo bloquea).
Con el archivo nuevo en tu equipo:

```bash
pip install pandas openpyxl
python scripts/agregar.py "ruta/Caracterizacion.xlsx" data/comunas.geojson data
git add data && git commit -m "Actualiza datos" && git push
```
Vercel vuelve a publicar solo al recibir el push.

## Ver en local
```bash
python -m http.server 8000   # y abrir http://localhost:8000
```
(Abrir `index.html` con doble clic no funciona: el navegador bloquea la carga de `data/` desde archivo.)

## Fuentes
- Datos: caracterización de 10.467 estudiantes de Estud-IA cruzada con el formulario de inscripción (campos 3.3 Comuna y 3.4 Barrio). Todos tienen comuna registrada; si en una actualización alguno queda sin comuna, cuenta en el total con código 0 pero no aparece en el mapa.
- Límites: capa «Comunas y Corregimientos», Departamento Administrativo de Planeación, Alcaldía de Medellín (GeoMedellín), CC BY-SA, simplificada para la web.

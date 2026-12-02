"""Agrega la caracterización de Estud-IA por comuna/corregimiento de residencia.
Uso: python3 -I agregar.py <xlsx> <geojson_in> <out_dir>
Salidas: conteos.csv, perfil.csv, barrios.csv, comunas.geojson (con nombre)."""
import sys, json, unicodedata
import pandas as pd

xlsx, geo_in, out = sys.argv[1], sys.argv[2], sys.argv[3]

COD = {
    'POPULAR': 1, 'SANTA CRUZ': 2, 'MANRIQUE': 3, 'ARANJUEZ': 4, 'CASTILLA': 5,
    'DOCE DE OCTUBRE': 6, 'ROBLEDO': 7, 'VILLA HERMOSA': 8, 'BUENOS AIRES': 9,
    'LA CANDELARIA': 10, 'LAURELES - ESTADIO': 11, 'LA AMERICA': 12, 'SAN JAVIER': 13,
    'EL POBLADO': 14, 'GUAYABAL': 15, 'BELEN': 16, 'PALMITAS': 50, 'SAN CRISTOBAL': 60,
    'ALTAVISTA': 70, 'SAN ANTONIO DE PRADO': 80, 'SANTA ELENA': 90,
}
NOMBRE = {
    1: 'Popular', 2: 'Santa Cruz', 3: 'Manrique', 4: 'Aranjuez', 5: 'Castilla',
    6: 'Doce de Octubre', 7: 'Robledo', 8: 'Villa Hermosa', 9: 'Buenos Aires',
    10: 'La Candelaria', 11: 'Laureles-Estadio', 12: 'La América', 13: 'San Javier',
    14: 'El Poblado', 15: 'Guayabal', 16: 'Belén', 50: 'San Sebastián de Palmitas',
    60: 'San Cristóbal', 70: 'Altavista', 80: 'San Antonio de Prado', 90: 'Santa Elena',
    0: 'Sin comuna registrada',
}
LINEA = {
    'INTELIGENCIA ARTIFICIAL': 'Inteligencia artificial', 'ANALISIS DE DATOS': 'Análisis de datos',
    'MARKETING DIGITAL': 'Marketing digital', 'PROGRAMACION': 'Programación',
    'CIBERSEGURIDAD': 'Ciberseguridad', 'NUBE E INFRAESTRUCTURA': 'Nube e infraestructura',
}

df = pd.read_excel(xlsx)
total_reg = len(df)
sin_comuna = df['Inscripción - 3.3 Comuna'].isna()
df['cod'] = df['Inscripción - 3.3 Comuna'].str.strip().map(COD)
assert df.loc[~sin_comuna, 'cod'].notna().all(), df.loc[~sin_comuna & df['cod'].isna(), 'Inscripción - 3.3 Comuna'].unique()
# Estudiantes que no cruzan con la inscripción: cuentan en el total con código 0, sin polígono en el mapa.
df['cod'] = df['cod'].fillna(0).astype(int)
df['capa'] = df['Capa']
df['linea'] = df['Línea de formación'].map(LINEA)
assert df['linea'].notna().all()

def edad(e):
    if e < 18: return '14 a 17'
    if e <= 28: return '18 a 28'
    if e <= 40: return '29 a 40'
    if e <= 59: return '41 a 59'
    return '60 o más'

NIVEL = {'NINGUNO': 'Primaria o menos', 'BASICA PRIMARIA': 'Primaria o menos',
         'BASICA SECUNDARIA': 'Secundaria o media', 'MEDIA': 'Secundaria o media',
         'TECNICO': 'Técnico o tecnólogo', 'TECNOLOGO': 'Técnico o tecnólogo',
         'PROFESIONAL': 'Profesional', 'ESPECIALISTA': 'Posgrado', 'MAESTRIA': 'Posgrado',
         'DOCTORADO': 'Posgrado'}
SEXO = {'FEMENINO': 'Mujer', 'MASCULINO': 'Hombre'}
SN = {'SI': 'Sí', 'NO': 'No'}

dims = {
    'Sexo': (df['Sexo'].map(SEXO).fillna('No reporta'), ['Mujer', 'Hombre', 'No reporta']),
    'Estrato': (df['Inscripción - 5.2 Estrato socioeconómico'].map(lambda v: f'Estrato {int(v)}' if pd.notna(v) else 'Sin dato'),
                [f'Estrato {i}' for i in range(1, 7)] + ['Sin dato']),
    'Edad': (df['Edad'].map(edad), ['14 a 17', '18 a 28', '29 a 40', '41 a 59', '60 o más']),
    'Nivel educativo': (df['Inscripción - 5.1 Máximo nivel de estudio'].map(NIVEL).fillna('Sin dato'),
                        ['Primaria o menos', 'Secundaria o media', 'Técnico o tecnólogo', 'Profesional', 'Posgrado', 'Sin dato']),
    'Empleado actualmente': (df['Inscripción - 5.3 ¿Es empleado actualmente?'].map(SN).fillna('Sin dato'), ['Sí', 'No', 'Sin dato']),
    'Víctima del conflicto': (df['Inscripción - 6.2 Víctima del conflicto'].map(SN).fillna('Sin dato'), ['Sí', 'No', 'Sin dato']),
    'Persona con discapacidad': (df['Inscripción - 6.1 Discapacidad'].map(SN).fillna('Sin dato'), ['Sí', 'No', 'Sin dato']),
    'Cabeza de hogar': (df['Inscripción - 6.6 Cabeza de hogar'].map(SN).fillna('Sin dato'), ['Sí', 'No', 'Sin dato']),
    'Población migrante': (df['Inscripción - 6.9 Población migrante'].map(SN).fillna('Sin dato'), ['Sí', 'No', 'Sin dato']),
}

# conteos
c = df.groupby(['cod', 'capa', 'linea']).size().reset_index(name='estudiantes')
c['comuna'] = c['cod'].map(NOMBRE)
c['tipo'] = c['cod'].map(lambda k: 'Sin dato' if k == 0 else ('Comuna' if k < 50 else 'Corregimiento'))
c[['cod', 'comuna', 'tipo', 'capa', 'linea', 'estudiantes']].to_csv(f'{out}/conteos.csv', index=False)

# perfil
rows = []
for dim, (serie, orden) in dims.items():
    t = df.assign(cat=serie).groupby(['cod', 'capa', 'linea', 'cat']).size().reset_index(name='estudiantes')
    t['dimension'] = dim
    t['orden'] = t['cat'].map({k: i for i, k in enumerate(orden)})
    assert t['orden'].notna().all(), (dim, t.loc[t['orden'].isna(), 'cat'].unique())
    rows.append(t)
p = pd.concat(rows).rename(columns={'cat': 'categoria'})
p['orden'] = p['orden'].astype(int)
p[['cod', 'capa', 'linea', 'dimension', 'categoria', 'orden', 'estudiantes']].to_csv(f'{out}/perfil.csv', index=False)

# barrios
def titulo(s):
    s = str(s).strip().title()
    for a, b in [(' De ', ' de '), (' La ', ' la '), (' El ', ' el '), (' Del ', ' del '), (' Y ', ' y '), (' Los ', ' los '), (' Las ', ' las ')]:
        s = s.replace(a, b)
    return s
df['barrio'] = df['Inscripción - 3.4 Barrio'].fillna('Sin dato').map(titulo)
b = df.groupby(['cod', 'capa', 'linea', 'barrio']).size().reset_index(name='estudiantes')
b.to_csv(f'{out}/barrios.csv', index=False)

# geojson con nombre
g = json.load(open(geo_in))
g['features'] = [f for f in g['features'] if int(f['properties'].get('cod', f['properties'].get('comuna'))) != 0]
for f in g['features']:
    props = f['properties']
    k = int(props.get('cod', props.get('comuna')))
    f['properties'] = {'cod': k, 'nombre': NOMBRE[k]}
json.dump(g, open(f'{out}/comunas.geojson', 'w'), separators=(',', ':'))

print('registros', total_reg, 'agregados', len(df), 'sin comuna', int(sin_comuna.sum()))
print('conteos', len(c), 'perfil', len(p), 'barrios', len(b))
print(df.groupby('cod').size().sort_values(ascending=False).head(5).to_string())

import assert from 'node:assert/strict'
import test from 'node:test'

import {
  CATEGORIAS_CHOCHOLAND, CATEGORIA_RESPALDO, categoriaChocholand, categoriaDeSlugViejo, conCategoriaChocholand, ordenCategoria, permitidoEnTienda,
} from '../src/lib/categoriasChocholand.ts'

const cat = (categoria, nombre = '', extra = {}) => categoriaChocholand({ categoria, nombre, ...extra })

test('son 18 categorías fijas', () => {
  assert.equal(CATEGORIAS_CHOCHOLAND.length, 18)
  assert.equal(new Set(CATEGORIAS_CHOCHOLAND).size, 18)
})

test('proteínas: por nombre (ISO, Isolate, Clear) y luego por la categoría de TSN', () => {
  assert.equal(cat('PROTEINA AISLADA', 'DYMATIZE. ISO 100, 5LB'), 'Proteína Aislada o Hidrolizada')
  assert.equal(cat('PROTEINA', 'NUTRICOST. WHEY PROTEIN ISOLATE, 60 SERV.'), 'Proteína Aislada o Hidrolizada')
  assert.equal(cat('PROTEINA ISOLATADA', 'VMI SPORTS. PROTOLYTE'), 'Proteína Aislada o Hidrolizada')
  assert.equal(cat('PROTEINA AISLADA', 'ELITE LABS. WHEY CLEAR PROTEIN GOLD'), 'Proteína Aislada o Hidrolizada')
  assert.equal(cat('PROTEINA VEGETAL', 'ALLMAX NUTRITION. ISOPLANT, 600 GR.'), 'Proteína Aislada o Hidrolizada')
  assert.equal(cat('PROTEINA CONCENTRADA', 'MUSCLETECH. NITROTECH WHEY GOLD'), 'Proteína Suero de Leche')
  assert.equal(cat('PROTEINA CONCENTRADO', 'CELLUCOR. WHEY SPORT'), 'Proteína Suero de Leche')
  assert.equal(cat('PROTEINA', 'PRIMEVAL LABS. WHEY PROTEIN, 60 SERV.'), 'Proteína Suero de Leche')
  assert.equal(cat('PROTEINA PARA LA MUJER', 'ORGANIC SPORT. WHEY WOMAN'), 'Proteína Suero de Leche')
  assert.equal(cat('BLEND PROTEIN (HIDROLIZADO + CONCENTRADO)', 'ELITE LABS GOLD SERIES. WHEY GOLD, 5LB'), 'Proteína Mezcla')
  assert.equal(cat('PROTEINA MEZCLA O BLEND', 'OPTIMUM NUTRITION. GOLD STANDARD'), 'Proteína Mezcla')
  assert.equal(cat('CASEINA', 'NUTRABIO. MICELLAR CASEIN'), 'Proteína Mezcla')
  assert.equal(cat('PROTEINA VEGETAL', 'GAT SPORT. PLANT PROTEIN'), 'Proteína Mezcla')
  assert.equal(cat('PROTEINA DE CARNE', 'MUSCLEMEDS. CARNIVOR, 56 SERV.'), 'Proteína de Carne')
  assert.equal(cat('PROTEINA BEBIDA', 'REDCON 1. MRE PROTEIN SHAKE'), 'Snacks y Bebidas')
  assert.equal(cat('CAFE + PROTEINA', 'SMARTER SNACKS. DRINK SMART PROTEIN'), 'Snacks y Bebidas')
})

test('pre-entrenos: con estimulante salvo que TSN o el nombre digan lo contrario', () => {
  assert.equal(cat('PRE ENTRENO', 'INSANE LABZ. PSYCHOTIC, 35 SERV.'), 'Pre-entreno con estimulante')
  assert.equal(cat('PRE ENTRENO/HIGH STIM', 'CONDEMNED LABZ. CONVICT'), 'Pre-entreno con estimulante')
  assert.equal(cat('PRE ENTRENO/NON-STIM', 'GAT SPORT. NITRAFLEX KAOS (STIM FREE)'), 'Pre-entreno sin estimulantes')
  assert.equal(cat('PRE ENTRENO', 'TRAIN NAKED LABS. GLYCOPUMP, 64/32 SERV.'), 'Pre-entreno sin estimulantes')
  assert.equal(cat('PRE ENTRENO', "VMI SPORTS. PUMP N'FLOW, 32 SERV."), 'Pre-entreno sin estimulantes')
  assert.equal(cat('PRE ENTRENO', 'GAT SPORT. PUMPTROPIC, 40/20 SERV.'), 'Pre-entreno sin estimulantes')
  assert.equal(cat('CITRULINA', 'NUTRICOST. L-CITRULLINE MALATE'), 'Pre-entreno sin estimulantes')
  assert.equal(cat('ARGININA / CITRULINA'), 'Pre-entreno sin estimulantes')
  assert.equal(cat('ARGININA/CITRULINA'), 'Pre-entreno sin estimulantes')
  assert.equal(cat('CAFEINA', 'ALLMAX NUTRITION. CAFEINE, 200 MG.'), 'Pre-entreno con estimulante')
})

test('carnitinas y CLA salen de termogénicos y salud', () => {
  assert.equal(cat('TERMOGENICO', 'NUTRABIO. L-CARNITINA 3000'), 'Carnitina y CLA')
  assert.equal(cat('TERMOGENICO', 'PURE NUTRITION. ACETYL L-CARNITINE'), 'Carnitina y CLA')
  assert.equal(cat('TERMOGENICO', 'EVOGEN. CARNIGEN, 50 SERV.'), 'Carnitina y CLA')
  assert.equal(cat('TERMOGENICO', 'USN. L-CARNICUT 3500 LIQ.'), 'Carnitina y CLA')
  assert.equal(cat('TERMOGENICO', 'BPI SPORTS. CLA + CARNITINA'), 'Carnitina y CLA')
  assert.equal(cat('SALUD', 'NUTRICOST. CLA, 2400 MG.'), 'Carnitina y CLA')
  assert.equal(cat('SALUD', 'NUTRICOST. BENTONITE CLAY'), 'Vitaminas y Salud')
  assert.equal(cat('TERMOGENICO', 'NUTREX RESEARCH. LIPO 6 BLACK'), 'Termogénicos')
  assert.equal(cat('TÉ VERDE', 'RS SUPPS. GREEN TEA'), 'Termogénicos')
})

test('las demás categorías de TSN', () => {
  assert.equal(cat('CREATINA', 'GAT SPORT. CREATINA'), 'Creatina')
  assert.equal(cat('GLUTAMINA'), 'Glutamina')
  assert.equal(cat('LEUCINA'), 'Aminoácidos')
  assert.equal(cat('AMINOACIDOS + CAFEINA'), 'Aminoácidos')
  assert.equal(cat('ACCESORIO', 'PERFECT SHAKER'), 'Shakers y Accesorios')
  assert.equal(cat('PINTURA O BRONCEADOR'), 'Shakers y Accesorios')
  assert.equal(cat('ROPA'), 'Ropa Deportiva')
  assert.equal(cat('BEBIDA ENERGETICA'), 'Snacks y Bebidas')
  assert.equal(cat('GALLETA O BARRA'), 'Snacks y Bebidas')
  assert.equal(cat('CARBOHIDRATOS', 'DRAGON PHARMA. CREAMY RICE CEREAL'), 'Snacks y Bebidas')
  assert.equal(cat('SALUD', 'NUTRICOST. DEXTROSE, 20 GR.'), 'Snacks y Bebidas')
  assert.equal(cat('MAGNESIOS'), 'Vitaminas y Salud')
  assert.equal(cat('PRECURSOR DEL SUEÑO'), 'Vitaminas y Salud')
})

test('combos, fármacos y CBD', () => {
  assert.equal(cat('COMBO', 'PURE ISOLATE + 1 WHEY GOLD'), 'Combos')
  assert.equal(cat('PROTEINA AISLADA', 'X', { es_combo: true }), 'Combos')
  assert.equal(cat('FÁRMACO', 'NANO PHARMA. DECA'), 'Fármacos')
  assert.equal(cat('COMBO', 'MESOFRANCE. GLUTEOLIFT PEPTONAS, 5 ML., (A partir de 10 AMPULAS)', { es_combo: true }), 'Fármacos')
  assert.equal(cat('CBD', "UNCLE PETE'S. PREMIUM CBD"), 'CBD y Delta 8')
  assert.equal(cat('DELTA 8', "UNCLE PETE'S. DELTA 8 GUMMIES"), 'CBD y Delta 8')
  assert.equal(cat('SALUD', 'GOMITAS CBD 25 MG', { restringido: true }), 'CBD y Delta 8')
  assert.equal(cat(null, 'ALGO RARO', { restringido: true }), 'Fármacos')
})

test('una categoría desconocida o vacía cae en la de respaldo (nunca se pierde)', () => {
  assert.equal(cat('CATEGORIA NUEVA QUE NADIE CONOCE'), CATEGORIA_RESPALDO)
  assert.equal(cat(null), CATEGORIA_RESPALDO)
  assert.equal(cat('   '), CATEGORIA_RESPALDO)
  assert.ok(CATEGORIAS_CHOCHOLAND.includes(CATEGORIA_RESPALDO))
})

test('conCategoriaChocholand solo cambia la categoría', () => {
  const p = { id: 'a', nombre: 'GAT SPORT. CREATINA', categoria: 'CREATINA', foto_url: 'x', image_url: 'y' }
  const r = conCategoriaChocholand(p)
  assert.deepEqual(r, { ...p, categoria: 'Creatina' })
  assert.equal(p.categoria, 'CREATINA')
})

test('orden fijo; las desconocidas al final', () => {
  assert.equal(ordenCategoria('Combos'), 0)
  assert.equal(ordenCategoria('Proteína Suero de Leche'), 1)
  assert.equal(ordenCategoria('CBD y Delta 8'), 17)
  assert.equal(ordenCategoria('Otra'), 18)
})

test('ligas viejas de categoría mandan a la nueva', () => {
  assert.equal(categoriaDeSlugViejo('creatina'), 'Creatina')
  assert.equal(categoriaDeSlugViejo('proteina'), 'Proteína Suero de Leche')
  assert.equal(categoriaDeSlugViejo('pre-entreno'), 'Pre-entreno con estimulante')
  assert.equal(categoriaDeSlugViejo('pre-entreno-non-stim'), 'Pre-entreno sin estimulantes')
  assert.equal(categoriaDeSlugViejo('proteina-aislada'), 'Proteína Aislada o Hidrolizada')
  assert.equal(categoriaDeSlugViejo('blend-protein-hidrolizado-concentrado'), 'Proteína Mezcla')
  assert.equal(categoriaDeSlugViejo('termogenico'), 'Termogénicos')
  assert.equal(categoriaDeSlugViejo('accesorio'), 'Shakers y Accesorios')
  assert.equal(categoriaDeSlugViejo('vitaminas'), 'Vitaminas y Salud')
  assert.equal(categoriaDeSlugViejo('no-existe-esto'), null)
})

test('permitidoEnTienda: fuera fármacos y CBD (Mercado Pago los prohíbe)', () => {
  const ok = (categoria, nombre, extra = {}) => permitidoEnTienda({ categoria, nombre, ...extra })
  // Fuera por categoría o por estar restringido
  assert.equal(ok('Farmaco', 'NANO PHARMA. SUSTANON, 250 MG., 10 ML.'), false)
  assert.equal(ok('CBD', 'ALGO, 30 ML.'), false)
  assert.equal(ok('Vitaminas', 'CUALQUIER COSA', { restringido: true }), false)
  assert.equal(ok('Combo', 'MESOFRANCE. GLUTEOLIFT PEPTONAS, 5 ML., 1 AMPULA', { es_combo: true }), false)
  // Fuera por nombre aunque TSN lo tenga en otra categoría
  assert.equal(ok('Vitaminas', 'BELKHA PHARMA. WINSTROL, 25 MG., 75 TABS.'), false)
  assert.equal(ok('Aminoacido', 'KRONOS PHARMA. IBUTAMOREN 25 MG., 100 TABS.'), false)
  assert.equal(ok('Vitaminas', 'RS SUPPS. RAW HGH, 60 CAPS.'), false)
  assert.equal(ok('Termogenico', 'NANO PHARMA. CLEMBUTEROL, 40 MCG., 100 TABS.'), false)
  assert.equal(ok('Vitaminas', 'GUMMIES CBD 300 MG'), false)
  // Se quedan los suplementos normales
  assert.equal(ok('Proteina', 'NANO PHARMA. NANO WHEY PERFORMANCE, 57 SERV., 4.4LB'), true)
  assert.equal(ok('Creatina', 'GAT SPORT. CREATINA, 100 SERV., 500 GR.'), true)
  assert.equal(ok('Combo', 'GAT SPORT. CREATINA, 100 SERV., 500 GR. (2 PIEZAS)', { es_combo: true }), true)
  assert.equal(ok('Vitaminas', 'NUTRICOST. MELATONIN GUMMIES (SUPPORTS SLEEP), 3MG., 180 GUMMIES'), true)
  assert.equal(ok('Pre-entreno', 'AFTER DARK. VOID PRE-WORKOUT, 21 SERV.'), true)
  assert.equal(ok('Vitaminas', 'DECAFFEINATED GREEN TEA'), true)
})

test('yohimbina fuera de la tienda', () => {
  assert.equal(permitidoEnTienda({ categoria: 'Termogenico', nombre: 'GOT7. YOHIMBINE + CAFFEINE, 100 CAPS.' }), false)
  assert.equal(permitidoEnTienda({ categoria: 'Termogenico', nombre: 'PURE NUTRITION. YOHIMBINE HCL, 2.5 MG., 90 CAPS.' }), false)
})

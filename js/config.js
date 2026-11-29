/* Monster vs Aliens · configuración de los módulos comunes (kk-comun). Datos separados: base IndexedDB «monstervsaliens». */
(function (g) {
  'use strict';
  const DB = g.KKDB.crear({ nombre: 'monstervsaliens', version: 1, almacenes: {} });   // el perfil va en meta('perfil')
  // version.json de Monster vs Aliens en Drive (carpeta de Jose 1nxpzILFb07Cg_vR9ySelki8wcBgOq4Tx). Se rellena en la entrega.
  const VERSION_JSON_ID = '1Mopk7ZtJe9eP3--7fERyzzKztNRoCz2J';
  const ACT = g.KKActualizador.crear({ db: DB, app: 'Monster vs Aliens', urlDefecto: 'https://drive.usercontent.google.com/download?id=' + VERSION_JSON_ID + '&export=download&confirm=t', version: () => g.KK_VERSION });
  g.MVAConfig = { DB, ACT, VERSION_JSON_ID };
})(window);

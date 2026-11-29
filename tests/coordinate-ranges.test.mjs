import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { prepareCityBounds, rectangleInsidePolygon } from "../scripts/lib/coordinate-bounds.mjs";
import { optionsPage } from "./helpers/options-page.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const compiled = await build({ entryPoints: ["src/countries/presets.ts"], absWorkingDir: root, bundle: true, write: false, format: "esm", platform: "browser", logLevel: "silent" });
const api = await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString("base64")}`);
const catalog = JSON.parse(await readFile(new URL("../src/countries/catalog.json", import.meta.url), "utf8"));
const geometry = JSON.parse(await readFile(new URL("./fixtures/countries/geometry.json", import.meta.url), "utf8"));
const bounds = (west, south, east, north) => ({ latitude: { min: south, max: north }, longitude: { min: west, max: east } });
const square = (west, south, east, north) => [[west,south],[east,south],[east,north],[west,north],[west,south]];
const corners = b => [[b.longitude.min,b.latitude.min],[b.longitude.max,b.latitude.min],[b.longitude.max,b.latitude.max],[b.longitude.min,b.latitude.max]];

// Independent containment oracle: winding numbers and orientation-based edge
// intersections, instead of the preparer's ray casting / parametric clipping.
const cross = (a,b,c) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function inRing(point, ring) {
  let winding = 0;
  for (let i=0;i<ring.length-1;i++) {
    const a=ring[i],b=ring[i+1],side=cross(a,b,point);
    if(a[1]<=point[1]&&b[1]>point[1]&&side>0)winding++;
    if(a[1]>point[1]&&b[1]<=point[1]&&side<0)winding--;
  }
  return winding!==0;
}
function onSegment(a,b,p) { return cross(a,b,p)===0 && p[0]>=Math.min(a[0],b[0])&&p[0]<=Math.max(a[0],b[0])&&p[1]>=Math.min(a[1],b[1])&&p[1]<=Math.max(a[1],b[1]); }
function edgesIntersect(a,b,c,d) {
  const abC=cross(a,b,c),abD=cross(a,b,d),cdA=cross(c,d,a),cdB=cross(c,d,b);
  return (abC*abD<0&&cdA*cdB<0)||onSegment(a,b,c)||onSegment(a,b,d)||onSegment(c,d,a)||onSegment(c,d,b);
}
function certified(b,polygon) {
  const box=corners(b);
  if(!box.every(point=>inRing(point,polygon[0])&&!polygon.slice(1).some(ring=>inRing(point,ring))))return false;
  for(const ring of polygon)for(let i=0;i<ring.length-1;i++){
    const a=ring[i],z=ring[i+1];
    if(Math.max(a[0],z[0])<b.longitude.min||Math.min(a[0],z[0])>b.longitude.max||Math.max(a[1],z[1])<b.latitude.min||Math.min(a[1],z[1])>b.latitude.max)continue;
    if(a[0]>=b.longitude.min&&a[0]<=b.longitude.max&&a[1]>=b.latitude.min&&a[1]<=b.latitude.max)return false;
    if(box.some((p,index)=>edgesIntersect(a,z,p,box[(index+1)%4])))return false;
  }
  return true;
}

test("every city bundles nondegenerate numeric intervals wholly inside its source country and city region", () => {
  assert.equal(catalog.version,2); assert.equal(catalog.coordinatePrecision,8);
  let count=0;
  for(const country of catalog.countries)for(const city of country.cities){
    count++; assert.equal(Object.hasOwn(city,"points"),false);
    const b=city.coordinateBounds,witness=geometry.cities[city.id];
    let possibilities=1;
    for(const [key,limit]of[["latitude",90],["longitude",180]]){
      const range=b[key];assert.ok(Number.isFinite(range.min)&&Number.isFinite(range.max)&&range.min<range.max);
      assert.ok(range.min>=-limit&&range.max<=limit);
      const cells=Math.round(range.max*1e8)-Math.round(range.min*1e8)+1;
      assert.ok(cells>1&&cells<=2**32);possibilities*=cells;
    }
    assert.ok(possibilities>80_000_000,city.name);
    assert.ok(geometry.countries[country.code].some(polygon=>certified(b,polygon)),`${country.code}/${city.name}: complete country containment`);
    if(witness.method==="urban-polygon")assert.ok(witness.urban.some(polygon=>certified(b,polygon)),`${city.name}: complete urban containment`);
    else for(const[x,y]of corners(b))assert.ok(Math.hypot((x-witness.anchor[0])*111320*Math.cos(witness.anchor[1]*Math.PI/180),(y-witness.anchor[1])*111320)<8,city.name);
  }
  assert.equal(count,1007);
});

test("geometry preparation rejects concave gaps, enclosed holes, border contact and missing safe ranges", () => {
  const outer=square(-10,-10,10,10);
  assert.equal(rectangleInsidePolygon(bounds(-2,-2,2,2),[outer]),true);
  assert.equal(rectangleInsidePolygon(bounds(-2,-2,2,2),[outer,square(-1,-1,1,1)]),false);
  const concave=[[0,0],[6,0],[6,6],[4,6],[4,2],[2,2],[2,6],[0,6],[0,0]];
  assert.equal(rectangleInsidePolygon(bounds(1,1,5,5),[concave]),false);
  assert.equal(rectangleInsidePolygon(bounds(-10,-2,2,2),[outer]),false);
  const args={anchor:[0,0],seeds:[{latitude:0,longitude:0}],countries:[[square(-0.02,-0.02,0.02,0.02)]],urban:[]};
  const result=prepareCityBounds(args);
  assert.ok(certified(result,args.countries[0]));
  assert.throws(()=>prepareCityBounds({...args,countries:[[outer,square(-1,-1,1,1)]]}),/No safe coordinate/);
  const dateline=prepareCityBounds({anchor:[179.99999,0],seeds:[{latitude:0,longitude:179.99999}],countries:[[square(179.9,-0.1,180,0.1)]],urban:[]});
  assert.ok(dateline.longitude.min<dateline.longitude.max&&dateline.longitude.max<180);
});

test("numeric generation includes range endpoints and rejects biased tail words without falling back to Math.random", t => {
  const words=[0,3,0xffffffff,2,2]; let draws=0;
  t.mock.method(globalThis.crypto,"getRandomValues",array=>{array[0]=words[draws++];return array});
  t.mock.method(Math,"random",()=>{throw Error("Unexpected Math.random")});
  const b=bounds(0,-1.00000002,0.00000003,-1);
  assert.deepEqual(api.generateCoordinates(b),{latitude:-1.00000002,longitude:0.00000003});
  assert.deepEqual(api.generateCoordinates(b),{latitude:-1,longitude:0.00000002});
  assert.equal(draws,5);
  for(const bad of [bounds(0,0,1,0),bounds(1,0,0,1),bounds(0,91,1,92),bounds(181,0,182,1),bounds(0,0,NaN,1)])assert.throws(()=>api.generateCoordinates(bad),/диапазон/);
});

test("repeated generation produces new numeric pairs from intervals rather than a small point palette", t => {
  let word=0;
  t.mock.method(globalThis.crypto,"getRandomValues",array=>{array[0]=word++;return array});
  const city=api.COUNTRY_PRESETS.find(country=>country.code==="US").cities[0],seen=new Set();
  for(let index=0;index<1000;index++){
    const point=api.generateCoordinates(city.coordinateBounds);
    assert.ok(point.latitude>=city.coordinateBounds.latitude.min&&point.latitude<=city.coordinateBounds.latitude.max);
    assert.ok(point.longitude>=city.coordinateBounds.longitude.min&&point.longitude<=city.coordinateBounds.longitude.max);
    seen.add(JSON.stringify(point));
  }
  assert.equal(seen.size,1000);assert.equal(word,2000);
});

test("regenerating selected-city coordinates preserves other edits, never saves and uses only local data", async t => {
  const ui=optionsPage({language:null});t.after(ui.close);await ui.flush();
  assert.equal(ui.query("#regenerate-coordinates").disabled,true);
  for(const key of["fetch","XMLHttpRequest","WebSocket","EventSource"])ui.window[key]=()=>{throw Error("Unexpected network request")};
  let word=0;ui.window.crypto.getRandomValues=array=>{array[0]=word++;return array};
  const country=ui.query("#profile-country");country.value="US";country.dispatchEvent(new ui.window.Event("change",{bubbles:true}));
  for(const[name,value]of Object.entries({name:"123",languages:"",locale:"fr-CA",timeZone:"UTC",keyboardLayout:"native"}))ui.set(name,value);
  const nonCoordinates=()=>Object.fromEntries(["name","languages","locale","timeZone","keyboardLayout"].map(name=>[name,ui.query(`[name="${name}"]`).value]));
  const preserved=nonCoordinates(),before=[ui.query('[name="latitude"]').value,ui.query('[name="longitude"]').value];
  const selected=api.COUNTRY_PRESETS.find(country=>country.code==="US").cities.find(city=>city.id===ui.query("#profile-city").value);
  ui.click("#regenerate-coordinates");
  assert.equal(word,5);assert.deepEqual(nonCoordinates(),preserved);
  const after=[Number(ui.query('[name="latitude"]').value),Number(ui.query('[name="longitude"]').value)];
  assert.notDeepEqual(after.map(String),before);
  assert.ok(after[0]>=selected.coordinateBounds.latitude.min&&after[0]<=selected.coordinateBounds.latitude.max);
  assert.ok(after[1]>=selected.coordinateBounds.longitude.min&&after[1]<=selected.coordinateBounds.longitude.max);
  assert.equal(ui.messages.some(message=>message.operation==="save"),false);assert.equal(ui.permissionRequests.length,0);
  ui.click("#save-profile");await ui.flush();
  assert.equal(word,5);assert.equal(ui.snapshot().regionalProfile.name,"123");assert.equal(ui.snapshot().regionalProfile.timeZone,"UTC");
  assert.deepEqual(ui.snapshot().regionalProfile.geolocation,{latitude:after[0],longitude:after[1]});
  assert.equal(ui.query("#regenerate-coordinates").disabled,true);
});

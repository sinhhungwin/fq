export function createLensStockModule() {
  const STEP = 0.25;
  const state = { options: [], selectedOption: null, wheels: {}, pendingResult: null, activeOptionIndex: -1, lastFocus: null };
  let rootElement = null;
  const $ = id => rootElement?.querySelector(`#${CSS.escape(id)}`) || null;

  function diopterToSteps(value) { return Math.round(Number(value) * 4); }
  function stepsToDiopter(steps) { return steps * STEP; }
  function formatDiopter(steps) { const n = stepsToDiopter(steps); return n === 0 ? "0.00" : `${n > 0 ? "+" : ""}${n.toFixed(2)}`; }
  function normalizeText(value) { return String(value || "").normalize("NFC").trim().replace(/\s+/g, " "); }
  function normalizeHeader(value) { return normalizeText(value).replace(/^\uFEFF/, "").toLocaleLowerCase("vi").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9]/g, ""); }
  function parseDiopterNumber(value) { const normalized = String(value).trim().replace(",", "."); return /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(normalized) ? Number(normalized) : NaN; }
  function parseMoney(value) { const digits=String(value??"").replace(/[^0-9]/g,""); return digits?Number(digits):null; }
  function formatMoney(value) { return Number.isFinite(value)?new Intl.NumberFormat("vi-VN",{style:"currency",currency:"VND",maximumFractionDigits:0}).format(value):"Chưa có giá"; }

  function parseCsv(text) {
    const rows = []; let row = [], field = "", quoted = false;
    text = String(text || "").replace(/^\uFEFF/, "");
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) { if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; } else if (ch === '"') quoted = false; else field += ch; }
      else if (ch === '"') quoted = true;
      else if (ch === ",") { row.push(field); field = ""; }
      else if (ch === "\n") { row.push(field.replace(/\r$/, "")); if (row.some(v => v.trim())) rows.push(row); row = []; field = ""; }
      else field += ch;
    }
    row.push(field.replace(/\r$/, "")); if (row.some(v => v.trim())) rows.push(row);
    return rows;
  }

  function extractDiopterRange(text, label) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const stop = label.toUpperCase() === "SPH" ? "(?=\\s*CYL\\s*:|$)" : "(?=\\s+(?:SPH|ADD|AXIS)\\s*:|$)";
    const match = String(text).match(new RegExp(`${escaped}\\s*:\\s*([+-]?(?:\\d+(?:[.,]\\d+)?|[.,]\\d+))(?:\\s+([+-]?(?:\\d+(?:[.,]\\d+)?|[.,]\\d+)))?\\s*${stop}`, "i"));
    if (!match) return null;
    const first = parseDiopterNumber(match[1]), second = match[2] == null ? first : parseDiopterNumber(match[2]);
    if (!Number.isFinite(first) || !Number.isFinite(second)) return null;
    const a = diopterToSteps(first), b = diopterToSteps(second);
    return { minSteps: Math.min(a, b), maxSteps: Math.max(a, b) };
  }
  function parseProductName(code) { return normalizeText(String(code).split(/\bSPH\s*:/i)[0]); }
  function findColumnValue(row, aliases) { for (const alias of aliases) if (Object.hasOwn(row, alias)) return normalizeText(row[alias]); return ""; }
  function slug(value) { return normalizeHeader(value).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "file"; }

  function parseLensRow(row, sourceFile, sourceRow) {
    const code = findColumnValue(row, ["ma", "code", "masanpham", "productcode"]);
    const sph = extractDiopterRange(code, "SPH"), cyl = extractDiopterRange(code, "CYL");
    if (!code || !sph || !cyl) return null;
    const brandRaw = findColumnValue(row, ["hang", "brand", "nhanhieu"]);
    const brand = brandRaw ? brandRaw.charAt(0).toLocaleUpperCase("vi") + brandRaw.slice(1) : "Không rõ hãng";
    const option = { id: `${slug(sourceFile)}-row-${sourceRow}`, brand, color: findColumnValue(row,["mau","color"]), productName: parseProductName(code), originalCode: code, invoiceName: findColumnValue(row,["tenhoadon","invoicename"]), orderName: findColumnValue(row,["tendathang","ordername"]), price:parseMoney(findColumnValue(row,["gia","price"])),sphMinSteps:sph.minSteps,sphMaxSteps:sph.maxSteps,cylMinSteps:cyl.minSteps,cylMaxSteps:cyl.maxSteps,sourceFile,sourceRow };
    option.searchableText = normalizeText([option.brand,option.color,option.productName,option.originalCode,option.invoiceName,option.orderName,`sph ${formatDiopter(option.sphMinSteps)} ${formatDiopter(option.sphMaxSteps)}`,`cyl ${formatDiopter(option.cylMinSteps)} ${formatDiopter(option.cylMaxSteps)}`].join(" ")).toLocaleLowerCase("vi");
    return option;
  }
  function createLensOptionsFromRows(rows, sourceFile) {
    if (!rows.length) return {options:[],skipped:0};
    const headers = rows[0].map(normalizeHeader), options=[]; let skipped=0;
    rows.slice(1).forEach((values,index)=>{ const row={}; headers.forEach((h,i)=>row[h]=values[i]||""); const option=parseLensRow(row,sourceFile,index+2); if(option) options.push(option); else { skipped++; console.warn(`[Lens Stock Checker] Bỏ qua ${sourceFile}, dòng ${index+2}: thiếu hoặc sai SPH/CYL trong cột Mã.`); } });
    return {options,skipped};
  }
  function exactKey(o) { return [o.brand,o.originalCode,o.sphMinSteps,o.sphMaxSteps,o.cylMinSteps,o.cylMaxSteps,o.color,o.orderName,o.price].map(v=>normalizeText(v).toLocaleLowerCase("vi")).join("|"); }
  function deduplicateExactOptions(options) { const seen=new Set(); return options.filter(o=>{const k=exactKey(o); if(seen.has(k)) return false; seen.add(k); return true;}); }
  function sortLensOptions(options) { return options.sort((a,b)=>a.brand.localeCompare(b.brand,"vi")||a.productName.localeCompare(b.productName,"vi")||a.sphMinSteps-b.sphMinSteps||a.sphMaxSteps-b.sphMaxSteps||a.cylMinSteps-b.cylMinSteps||a.cylMaxSteps-b.cylMaxSteps); }
  function productKey(o){return [o.brand,o.productName,o.color].map(v=>normalizeText(v).toLocaleLowerCase("vi")).join("|");}
  function groupLensOptions(options){const groups=new Map();options.forEach(option=>{const key=productKey(option);if(!groups.has(key))groups.set(key,{id:`group-${slug(key)}`,brand:option.brand,color:option.color,productName:option.productName,variants:[]});groups.get(key).variants.push(option);});return sortLensOptions([...groups.values()].map(group=>{group.sphMinSteps=Math.min(...group.variants.map(o=>o.sphMinSteps));group.sphMaxSteps=Math.max(...group.variants.map(o=>o.sphMaxSteps));group.cylMinSteps=Math.min(...group.variants.map(o=>o.cylMinSteps));group.cylMaxSteps=Math.max(...group.variants.map(o=>o.cylMaxSteps));group.searchableText=normalizeText(group.variants.map(o=>o.searchableText).join(" ")).toLocaleLowerCase("vi");group.originalCode=`${group.variants.length} option dữ liệu gốc`;group.sourceFile=[...new Set(group.variants.map(o=>o.sourceFile))].join(", ");group.sourceRow=group.variants.map(o=>o.sourceRow).join(", ");return group;}));}

  async function loadManifest() { const response=await fetch("modules/lens-stock/data/manifest.json",{cache:"no-store"}); if(!response.ok) throw new Error(`manifest HTTP ${response.status}`); const data=await response.json(); if(!Array.isArray(data.files)) throw new Error("manifest.files không phải mảng"); return data.files; }
  async function loadSingleCsvFile(file) { const response=await fetch(`modules/lens-stock/data/${encodeURIComponent(file)}`,{cache:"no-store"}); if(!response.ok) throw new Error(`HTTP ${response.status}`); const text=await response.text(); return createLensOptionsFromRows(parseCsv(text),file); }
  async function loadCsvFiles(files) { const settled=await Promise.allSettled(files.map(loadSingleCsvFile)); const options=[];let skipped=0;const failures=[]; settled.forEach((r,i)=>{if(r.status==="fulfilled"){options.push(...r.value.options);skipped+=r.value.skipped;}else{failures.push(`${files[i]} (${r.reason.message})`);console.warn(`[Lens Stock Checker] Không tải được ${files[i]}`,r.reason);}}); return {options:sortLensOptions(deduplicateExactOptions(options)),skipped,failures,loaded:files.length-failures.length}; }
  async function loadData(){try{const files=await loadManifest();const result=await loadCsvFiles(files);state.options=groupLensOptions(result.options);if(!state.options.length)throw new Error("Không có option SPH/CYL hợp lệ");$("lens-search").disabled=false;$("selector-toggle").disabled=false;const extra=result.skipped?` Đã bỏ qua ${result.skipped} dòng không có dữ liệu SPH/CYL phù hợp.`:"";const failed=result.failures.length?` Không tải được: ${result.failures.join(", ")}.`:"";setStatus(`Đã tải ${state.options.length} loại tròng kính từ ${result.loaded} file dữ liệu.${extra}${failed}`,result.failures.length?"warning":"success");renderLensSelector(state.options);}catch(error){console.error(error);setStatus("Không thể tải dữ liệu tròng kính. Hãy kiểm tra data/manifest.json và chạy ứng dụng bằng local server.","error");}}
  function setStatus(text,type){const el=$("data-status");el.textContent=text;el.className=`status status-${type}`;}
  function optionLabel(o){return `${o.brand} — ${o.productName}`;}
  function rangeText(o,type){return `${formatDiopter(o[`${type}MinSteps`])} → ${formatDiopter(o[`${type}MaxSteps`])}`;}
  function supportedRangesText(o,type){const variants=o.variants||[o],seen=new Set();return variants.map(v=>rangeText(v,type)).filter(text=>{if(seen.has(text))return false;seen.add(text);return true;}).join(" và ");}
  function priceRangeText(o){const prices=[...new Set((o.variants||[o]).map(v=>v.price).filter(Number.isFinite))].sort((a,b)=>a-b);if(!prices.length)return "Chưa có giá";return prices.length===1?formatMoney(prices[0]):`${formatMoney(prices[0])} – ${formatMoney(prices.at(-1))}`;}
  function sameProduct(a,b){return normalizeText(a.brand).toLocaleLowerCase("vi")===normalizeText(b.brand).toLocaleLowerCase("vi")&&normalizeText(a.productName).toLocaleLowerCase("vi")===normalizeText(b.productName).toLocaleLowerCase("vi")&&normalizeText(a.color).toLocaleLowerCase("vi")===normalizeText(b.color).toLocaleLowerCase("vi");}
  function getPrescriptionPrice(option,od,os,options=state.options){const pool=option.variants||options.flatMap(o=>o.variants||[o]);const candidates=pool.filter(o=>sameProduct(o,option)&&Number.isFinite(o.price));const match=eye=>candidates.find(o=>checkEyeAgainstSelectedOption(eye.sphSteps,eye.cylSteps,o).valid)||null;const odOption=match(od),osOption=match(os);if(!odOption||!osOption)return null;return {total:(odOption.price+osOption.price)/2,odPrice:odOption.price/2,osPrice:osOption.price/2,odOption,osOption,mixed:odOption.id!==osOption.id};}
  function renderLensSelector(options){const list=$("lens-options");list.innerHTML="";state.activeOptionIndex=-1;if(!options.length){const p=document.createElement("p");p.className="empty-option";p.textContent="Không tìm thấy loại tròng phù hợp.";list.append(p);return;}options.forEach((o,i)=>{const el=document.createElement("div");el.className="option";el.role="option";el.dataset.id=o.id;el.dataset.index=i;el.tabIndex=-1;const title=document.createElement("strong");title.textContent=optionLabel(o);const detail=document.createElement("small");detail.textContent=`SPH: ${supportedRangesText(o,"sph")} · CYL: ${supportedRangesText(o,"cyl")} · Giá cặp: ${priceRangeText(o)}`;el.append(title,detail);el.addEventListener("mousedown",e=>e.preventDefault());el.addEventListener("click",()=>selectLensOption(o));list.append(el);});}
  function filterLensOptions(query){const terms=normalizeText(query).toLocaleLowerCase("vi").split(" ").filter(Boolean);const filtered=state.options.filter(o=>terms.every(t=>o.searchableText.includes(t)));renderLensSelector(filtered);openSelector();}
  function openSelector(){const list=$("lens-options");list.hidden=false;$("lens-search").setAttribute("aria-expanded","true");}
  function closeSelector(){const list=$("lens-options");list.hidden=true;$("lens-search").setAttribute("aria-expanded","false");state.activeOptionIndex=-1;}
  function selectLensOption(option){state.selectedOption=option;$("lens-search").value=optionLabel(option);$("check-button").setAttribute("aria-disabled","false");$("form-message").hidden=true;closeSelector();renderSelectedOption();$("result").hidden=true;}
  function renderSelectedOption(){const o=state.selectedOption,el=$("selected-option");if(!o){el.hidden=true;return;}el.innerHTML="";const tag=document.createElement("div");tag.className="tag";tag.textContent="LOẠI TRÒNG ĐANG KIỂM TRA";const h=document.createElement("h3");h.textContent=optionLabel(o);const p=document.createElement("p");p.textContent=`SPH hỗ trợ: ${supportedRangesText(o,"sph")} · CYL hỗ trợ: ${supportedRangesText(o,"cyl")}`;const price=document.createElement("p");price.className="lens-price";price.textContent=`Giá cặp theo khoảng độ: ${priceRangeText(o)}`;const note=document.createElement("code");note.textContent=`${o.variants.length} option dữ liệu được gộp. Giá chính xác được tính sau khi nhập đơn.`;el.append(tag,h,p,price,note);el.hidden=false;}

  function createDiopterValues(min,max){const values=[];for(let i=diopterToSteps(min);i<=diopterToSteps(max);i++)values.push(i);return values;}
  function renderWheelPicker(containerId,label,min,max){const host=$(containerId),wrap=document.createElement("div"),heading=document.createElement("div"),wheel=document.createElement("div");heading.className="wheel-label";heading.textContent=label;wheel.className="wheel";wheel.tabIndex=0;wheel.setAttribute("role","listbox");wheel.setAttribute("aria-label",`${containerId.startsWith("od")?"Mắt phải":"Mắt trái"} ${label}`);const spacer1=document.createElement("div");spacer1.className="wheel-spacer";wheel.append(spacer1);createDiopterValues(min,max).forEach(steps=>{const el=document.createElement("div");el.className="wheel-option";el.role="option";el.dataset.steps=steps;el.textContent=formatDiopter(steps);wheel.append(el);});const spacer2=spacer1.cloneNode();wheel.append(spacer2);wrap.append(heading,wheel);host.append(wrap);state.wheels[containerId]={el:wheel,min:diopterToSteps(min),max:diopterToSteps(max),value:0,timer:null};wheel.addEventListener("scroll",()=>{clearTimeout(state.wheels[containerId].timer);updateWheelFromScroll(containerId,false);state.wheels[containerId].timer=setTimeout(()=>updateWheelFromScroll(containerId,true),80);},{passive:true});wheel.addEventListener("keydown",e=>{const w=state.wheels[containerId];let next=null;if(e.key==="ArrowUp")next=w.value-1;if(e.key==="ArrowDown")next=w.value+1;if(e.key==="Home")next=w.min;if(e.key==="End")next=w.max;if(next!==null){e.preventDefault();setWheelValue(containerId,next,true);}});setWheelValue(containerId,0,false);}
  function updateWheelFromScroll(id,snap){const w=state.wheels[id];const step=Math.round(w.el.scrollTop/52)+w.min;w.value=Math.max(w.min,Math.min(w.max,step));updateWheelSelection(id);if(snap)w.el.scrollTo({top:(w.value-w.min)*52,behavior:"smooth"});}
  function updateWheelSelection(id){const w=state.wheels[id];w.el.querySelectorAll(".wheel-option").forEach(el=>{const selected=Number(el.dataset.steps)===w.value;el.classList.toggle("selected",selected);el.setAttribute("aria-selected",String(selected));});w.el.setAttribute("aria-activedescendant",`${id}-${w.value}`);const current=w.el.querySelector(`[data-steps="${w.value}"]`);if(current)current.id=`${id}-${w.value}`;}
  function setWheelValue(id,steps,smooth){const w=state.wheels[id];w.value=Math.max(w.min,Math.min(w.max,steps));w.el.scrollTo({top:(w.value-w.min)*52,behavior:smooth?"smooth":"auto"});updateWheelSelection(id);}
  function getWheelValue(id){return state.wheels[id].value;}
  function checkEyeAgainstSelectedOption(sphSteps,cylSteps,option){const variants=option.variants||[option],matchedOption=variants.find(v=>sphSteps>=v.sphMinSteps&&sphSteps<=v.sphMaxSteps&&cylSteps>=v.cylMinSteps&&cylSteps<=v.cylMaxSteps)||null;return {sphSteps,cylSteps,matchedOption,sphValid:variants.some(v=>sphSteps>=v.sphMinSteps&&sphSteps<=v.sphMaxSteps),cylValid:variants.some(v=>cylSteps>=v.cylMinSteps&&cylSteps<=v.cylMaxSteps),get valid(){return Boolean(this.matchedOption);}};}
  function getSpecialQuarterWarnings(values){const labels={odSph:"OD SPH",odCyl:"OD CYL",osSph:"OS SPH",osCyl:"OS CYL"};return Object.entries(values).filter(([,v])=>v===-1||v===1).map(([key,v])=>`${labels[key]} ${formatDiopter(v)} cần được xác nhận lại với brand mắt.`);}
  function buildCheckResult(){const o=state.selectedOption,values={odSph:getWheelValue("od-sph"),odCyl:getWheelValue("od-cyl"),osSph:getWheelValue("os-sph"),osCyl:getWheelValue("os-cyl")};const od=checkEyeAgainstSelectedOption(values.odSph,values.odCyl,o),os=checkEyeAgainstSelectedOption(values.osSph,values.osCyl,o);return {option:o,values,od,os,pricing:getPrescriptionPrice(o,od,os),special:getSpecialQuarterWarnings(values),checkedAt:new Date()};}
  function eyeIssues(eye,option,prefix="khoảng hỗ trợ "){const issues=[];if(!eye.sphValid)issues.push(`SPH ${formatDiopter(eye.sphSteps)} nằm ngoài ${prefix}${formatDiopter(option.sphMinSteps)} đến ${formatDiopter(option.sphMaxSteps)}.`);if(!eye.cylValid)issues.push(`CYL ${formatDiopter(eye.cylSteps)} nằm ngoài ${prefix}${formatDiopter(option.cylMinSteps)} đến ${formatDiopter(option.cylMaxSteps)}.`);if(!eye.valid&&eye.sphValid&&eye.cylValid)issues.push("Tổ hợp SPH/CYL không khớp bất kỳ option dữ liệu gốc nào.");return issues;}
  function checkStock(){if(!state.selectedOption){const msg=$("form-message");msg.textContent="Vui lòng chọn một option tròng kính trước khi kiểm tra.";msg.hidden=false;$("lens-search").focus();return;}const result=buildCheckResult();state.pendingResult=result;if(result.od.valid&&result.os.valid&&!result.special.length)renderResultCard(result,"success");else openWarningModal(result);}
  function openWarningModal(result){const outside=!result.od.valid||!result.os.valid;$("modal-title").textContent=outside?"Đơn kính nằm ngoài khoảng độ":"Hãy check với brand mắt trước";const body=$("modal-body");body.innerHTML="";if(outside){[ ["OD",result.od],["OS",result.os] ].forEach(([name,eye])=>{const h=document.createElement("strong");h.textContent=`${name}: ${eye.valid?"Hợp lệ":"Không hợp lệ"}`;body.append(h);const issues=eyeIssues(eye,result.option);if(issues.length){const ul=document.createElement("ul");issues.forEach(x=>{const li=document.createElement("li");li.textContent=x;ul.append(li);});body.append(ul);}else body.append(document.createElement("br"));});}if(result.special.length){const h=document.createElement("strong");h.textContent="Cần xác nhận với brand mắt:";body.append(h);const ul=document.createElement("ul");result.special.forEach(x=>{const li=document.createElement("li");li.textContent=x;ul.append(li);});body.append(ul);}state.lastFocus=document.activeElement;$("modal-overlay").hidden=false;document.body.classList.add("no-scroll");$("warning-modal").focus();}
  function closeWarningModal(){$("modal-overlay").hidden=true;document.body.classList.remove("no-scroll");const r=state.pendingResult;if(r){const target=!r.od.valid?"od-sph":!r.os.valid?"os-sph":null;if(target)state.wheels[target].el.focus();else $("prescription").scrollIntoView({block:"center"});}else state.lastFocus?.focus();state.pendingResult=null;}
  function continueDespiteWarning(){const result=state.pendingResult;if(!result)return;$("modal-overlay").hidden=true;document.body.classList.remove("no-scroll");renderResultCard(result,"warning");state.pendingResult=null;}
  function renderResultCard(result,status){const el=$("result"),outside=!result.od.valid||!result.os.valid;el.className=`result-card${status==="warning"?" warning":""}`;el.innerHTML="";const h=document.createElement("h2");h.textContent=status==="success"?"✓ Đơn kính nằm trong khoảng độ hỗ trợ":outside?"⚠ Đã tiếp tục dù đơn kính nằm ngoài khoảng độ. Hãy xác nhận trực tiếp với brand mắt trước khi đặt.":"⚠ Đơn nằm trong khoảng độ, nhưng cần check với brand mắt trước khi đặt.";const meta=document.createElement("div");meta.className="result-meta";[optionLabel(result.option),`SPH hỗ trợ: ${rangeText(result.option,"sph")}`,`CYL hỗ trợ: ${rangeText(result.option,"cyl")}`].forEach(x=>{const p=document.createElement("p");p.textContent=x;meta.append(p);});if(result.pricing){const price=document.createElement("p");price.className="result-price";price.textContent=`Giá đơn kính: ${formatMoney(result.pricing.total)}`;meta.append(price);if(result.pricing.mixed){const detail=document.createElement("p");detail.className="price-detail";detail.textContent=`OD ${formatMoney(result.pricing.odOption.price)} / 2 + OS ${formatMoney(result.pricing.osOption.price)} / 2`;meta.append(detail);}}const eyes=document.createElement("div");eyes.className="result-eyes";[["OD",result.od],["OS",result.os]].forEach(([name,eye])=>{const div=document.createElement("div");div.className="eye-result";const issues=eyeIssues(eye,result.option,"");div.textContent=`${name}: SPH ${formatDiopter(eye.sphSteps)} / CYL ${formatDiopter(eye.cylSteps)} — `;const strong=document.createElement("span");strong.className=eye.valid?"valid":"invalid";strong.textContent=eye.valid?"Hợp lệ":"Không hợp lệ";div.append(strong);if(issues.length){const ul=document.createElement("ul");issues.forEach(x=>{const li=document.createElement("li");li.textContent=x;ul.append(li);});div.append(ul);}eyes.append(div);});el.append(h,meta,eyes);if(result.special.length){const p=document.createElement("p");p.className="warning-text";p.textContent=`Cảnh báo: ${result.special.join(" ")}`;el.append(p);}const source=document.createElement("p");source.className="source";source.textContent=`Mã gốc: ${result.option.originalCode} · File: ${result.option.sourceFile}, dòng ${result.option.sourceRow}`;const time=document.createElement("p");time.className="source";time.textContent=`Kiểm tra lúc: ${result.checkedAt.toLocaleTimeString("vi-VN",{hour:"2-digit",minute:"2-digit"})}, ${result.checkedAt.toLocaleDateString("vi-VN")}`;el.append(source,time);el.hidden=false;el.scrollIntoView({behavior:"smooth",block:"start"});}
  function resetApplication(){state.selectedOption=null;state.pendingResult=null;$("lens-search").value="";$("check-button").setAttribute("aria-disabled","true");$("form-message").hidden=true;$("selected-option").hidden=true;$("result").hidden=true;closeSelector();$("modal-overlay").hidden=true;document.body.classList.remove("no-scroll");Object.keys(state.wheels).forEach(id=>setWheelValue(id,0,false));$("lens-search").focus();}
  function trapModalKeydown(e){if($("modal-overlay").hidden)return;if(e.key==="Escape"){e.preventDefault();closeWarningModal();return;}if(e.key!=="Tab")return;const focusable=[...$("warning-modal").querySelectorAll("button,[tabindex]:not([tabindex='-1'])")];const first=focusable[0],last=focusable.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
  function moveActiveOption(delta){const items=[...$("lens-options").querySelectorAll(".option")];if(!items.length)return;state.activeOptionIndex=Math.max(0,Math.min(items.length-1,state.activeOptionIndex+delta));items.forEach((el,i)=>el.classList.toggle("active",i===state.activeOptionIndex));items[state.activeOptionIndex].scrollIntoView({block:"nearest"});}
  function handleDocumentClick(event) { if (!$("lens-selector").contains(event.target)) closeSelector(); }
  function init(){renderWheelPicker("od-sph","SPH",-20,20);renderWheelPicker("od-cyl","CYL",-6,6);renderWheelPicker("os-sph","SPH",-20,20);renderWheelPicker("os-cyl","CYL",-6,6);$("lens-search").addEventListener("input",e=>filterLensOptions(e.target.value));$("lens-search").addEventListener("focus",()=>{renderLensSelector(state.options);openSelector();});$("lens-search").addEventListener("keydown",e=>{if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();openSelector();moveActiveOption(e.key==="ArrowDown"?1:-1);}else if(e.key==="Enter"&&state.activeOptionIndex>=0){e.preventDefault();$("lens-options").querySelectorAll(".option")[state.activeOptionIndex]?.click();}else if(e.key==="Escape")closeSelector();});$("selector-toggle").addEventListener("click",()=>{$("lens-options").hidden?openSelector():closeSelector();$("lens-search").focus();});document.addEventListener("click",handleDocumentClick);$("check-button").addEventListener("click",checkStock);$("reset-button").addEventListener("click",resetApplication);$("choose-again").addEventListener("click",closeWarningModal);$("continue-button").addEventListener("click",continueDespiteWarning);$("modal-overlay").addEventListener("mousedown",e=>{if(e.target===$("modal-overlay"))closeWarningModal();});document.addEventListener("keydown",trapModalKeydown);loadData();}

  async function mount(root) {
    rootElement = root;
    rootElement.innerHTML = getMarkup();
    init();
  }

  function unmount() {
    document.removeEventListener("click", handleDocumentClick);
    document.removeEventListener("keydown", trapModalKeydown);
    document.body.classList.remove("no-scroll");
    Object.values(state.wheels).forEach((wheel) => clearTimeout(wheel.timer));
    rootElement?.replaceChildren();
    rootElement = null;
  }

  const api={diopterToSteps,stepsToDiopter,formatDiopter,parseMoney,formatMoney,parseCsv,normalizeHeader,parseDiopterNumber,extractDiopterRange,parseProductName,parseLensRow,createLensOptionsFromRows,deduplicateExactOptions,sortLensOptions,groupLensOptions,checkEyeAgainstSelectedOption,getSpecialQuarterWarnings,getPrescriptionPrice};
  return { mount, unmount, api };
}

export const lensStockApi = createLensStockModule().api;

function getMarkup() {
  return `
    <section class="lens-stock-module" aria-labelledby="lens-stock-heading">
      <div class="module-heading">
        <div><h2 id="lens-stock-heading">Kiểm tra khoảng độ tròng</h2><p>Đối chiếu nhanh đơn kính với option tròng đang có trong dữ liệu.</p></div>
      </div>
      <div id="data-status" class="status status-loading" role="status" aria-live="polite">Đang tải dữ liệu tròng kính...</div>
      <section class="panel" aria-labelledby="lens-heading">
        <div class="section-heading"><span>1</span><div><h2 id="lens-heading">Chọn loại tròng kính</h2><p>Các option khoảng độ của cùng một loại tròng được tự động gộp lại.</p></div></div>
        <div class="selector" id="lens-selector">
          <label for="lens-search">Tìm theo hãng, tên, thông số hoặc khoảng độ</label>
          <div class="combobox-wrap"><input id="lens-search" type="search" role="combobox" aria-autocomplete="list" aria-controls="lens-options" aria-expanded="false" autocomplete="off" placeholder="Ví dụ: Rocky Bluecut 1.56..." disabled><button id="selector-toggle" class="icon-button" type="button" aria-label="Mở danh sách option" aria-controls="lens-options" disabled><i class="bi bi-chevron-down"></i></button></div>
          <div id="lens-options" class="option-list" role="listbox" hidden></div>
        </div>
        <div id="selected-option" class="selected-card" hidden></div>
      </section>
      <section class="panel" id="prescription" aria-labelledby="rx-heading">
        <div class="section-heading"><span>2</span><div><h2 id="rx-heading">Nhập đơn kính</h2><p>Cuộn hoặc dùng phím mũi tên để chọn từng giá trị.</p></div></div>
        <div class="eyes-grid"><fieldset class="eye-card"><legend>Mắt phải <strong>OD</strong></legend><div class="wheels"><div id="od-sph"></div><div id="od-cyl"></div></div></fieldset><fieldset class="eye-card"><legend>Mắt trái <strong>OS</strong></legend><div class="wheels"><div id="os-sph"></div><div id="os-cyl"></div></div></fieldset></div>
        <p id="form-message" class="form-message" role="alert" hidden></p>
        <div class="actions"><button id="check-button" class="button button-primary" type="button" aria-disabled="true"><i class="bi bi-search"></i> Check Stock</button><button id="reset-button" class="button button-secondary" type="button"><i class="bi bi-arrow-counterclockwise"></i> Reset</button></div>
      </section>
      <section id="result" class="result-card" aria-live="polite" hidden></section>
      <p class="disclaimer">Kết quả chỉ phản ánh khoảng độ công bố trong CSV, không phải số lượng tồn kho thực tế.</p>
      <div id="modal-overlay" class="modal-overlay" hidden><section id="warning-modal" class="warning-dialog" role="dialog" aria-modal="true" aria-labelledby="modal-title" aria-describedby="modal-body" tabindex="-1"><div class="modal-mark" aria-hidden="true">!</div><h2 id="modal-title"></h2><div id="modal-body" class="modal-body"></div><div class="modal-actions"><button id="choose-again" class="button button-secondary" type="button">Chọn lại</button><button id="continue-button" class="button button-warning" type="button">Vẫn tiếp tục</button></div></section></div>
    </section>`;
}

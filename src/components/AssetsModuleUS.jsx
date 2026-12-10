import { confirmar } from "../lib/dialogos.js";
/**
 * AssetsModuleUS.jsx
 * CPA + Wealth Advisor Grade — Assets & Liabilities
 *
 * Asset classes covered:
 *   Real Estate        IRC §§ 121, 168, 469, 1031, 1250, 1400Z
 *   Equities/ETFs      IRC §§ 1221, 1222, 1091 (wash sale), 1202 (QSBS)
 *   Retirement Accts   IRC §§ 401, 408, 408A, 223, 401(a)(9) RMDs
 *   Crypto/Digital     IRS Notice 2014-21, Rev. Rul. 2023-14
 *   Business Interests IRC §§ 702, 1014, 1202 (QSBS), 338(h)(10)
 *
 * Liabilities covered:
 *   Mortgage           IRC § 163(h), §1014 step-up in basis
 *   HELOC              IRC § 163(h)(3) — only if used for home improvement
 *   Student Loans      IRC § 221 phase-out
 *   Investment Margin  IRC § 163(d) — investment interest expense
 *   Business Debt      IRC § 162 — fully deductible
 *   Auto / Personal    Not deductible
 *
 * Tax year: US_TAX_YEAR (usStateTax.js)
 */

import { useState, useMemo } from "react";
import Disclaimer from "./Disclaimer";
import BuscadorLista, { filtrarPorTexto } from "./BuscadorLista";
import { separarPorLimite } from "../lib/limitePlan.js";
import BloqueadosPorPlan from "./BloqueadosPorPlan";
import BarraComposicion from "./BarraComposicion";
import NumberInput from "./NumberInput";
import { US } from "../lib/jurisdictions/US.js";
import { US_LIMITS, US_TAX_YEAR, LTCG_BREAKPOINTS } from "../lib/jurisdictions/usStateTax.js";
import { exportPatrimonioPDF, exportDeudasPDF } from "../lib/pdfSectionExport.js";
import { exportInversionesExcel, exportDeudasExcel } from "../lib/excelExport.js";

// ─── Constants ───────────────────────────────────────────────────────────────
const C = {
  // Real estate
  PRIMARY_EXCLUSION_SINGLE:  250000,   // IRC § 121
  PRIMARY_EXCLUSION_MFJ:     500000,
  DEPRECIATION_RESIDENTIAL:  27.5,     // years — IRC § 168
  DEPRECIATION_COMMERCIAL:   39,
  RECAPTURE_RATE:            0.25,     // § 1250 unrecaptured depreciation
  // Equities
  WASH_SALE_DAYS:            30,       // IRC § 1091 — 30 days before/after
  QSBS_EXCLUSION:            0.00,     // § 1202: 100% exclusion up to $10M
  NIIT_THRESHOLD_SINGLE:     200000,   // § 1411
  NIIT_RATE:                 0.038,
  // Crypto
  CRYPTO_FIFO:               "fifo",
  // RMD ages
  RMD_START_AGE:             73,       // SECURE 2.0
  // LTCG (single), año vigente
  LTCG_0_MAX:                LTCG_BREAKPOINTS.single.cero,
  LTCG_15_MAX:               LTCG_BREAKPOINTS.single.quince,
};

// ─── Asset Types ──────────────────────────────────────────────────────────────
const ASSET_TYPES = [
  // Real Estate
  {v:"primary_home",   l:"Primary Residence",      cat:"real_estate",
   irc:"IRC § 121",    form:"Schedule D",
   desc:"Your main home. Eligible for gain exclusion on sale.",
   taxNote:"Up to $250K gain excluded (single) / $500K (MFJ) if owned & used 2 of last 5 years.",
   planning:"Track cost basis (purchase price + improvements). Keep records of all capital improvements — they increase basis. Consider exclusion timing strategy if married.",
   deprec:false},
  {v:"rental_res",     l:"Rental Property (Residential)", cat:"real_estate",
   irc:"IRC §§ 168, 469, 1031", form:"Schedule E",
   desc:"Residential rental property. Depreciate over 27.5 years.",
   taxNote:"Net rental income taxed as ordinary. Passive activity limits apply (§ 469). Depreciation deduction reduces taxable income annually.",
   planning:"Cost segregation study for accelerated depreciation. 1031 exchange to defer capital gains on sale. Real Estate Professional status (750+ hrs/yr) removes passive limits.",
   deprec:true, deprecYears:27.5},
  {v:"rental_com",     l:"Commercial Property",    cat:"real_estate",
   irc:"IRC §§ 168, 1031, 1250", form:"Schedule E",
   desc:"Commercial real estate. Depreciate over 39 years.",
   taxNote:"Depreciation over 39 years. Unrecaptured § 1250 gain taxed at max 25% on sale. 1031 exchange available.",
   planning:"Triple-net (NNN) leases reduce management burden. Delaware Statutory Trust (DST) for passive 1031 replacement property. QOZ for gain deferral.",
   deprec:true, deprecYears:39},
  {v:"land",           l:"Raw Land / Lot",          cat:"real_estate",
   irc:"IRC §§ 1221, 1231", form:"Schedule D",
   desc:"Land held for investment. No depreciation allowed.",
   taxNote:"Long-term capital gain rates if held 12+ months. No depreciation. IRC § 1231 asset if held in trade/business.",
   planning:"Opportunity Zone investment for gain deferral/exclusion. Installment sale to spread gain over multiple years.",
   deprec:false},

  // Equities
  {v:"stocks_etf",     l:"Stocks / ETFs",           cat:"equity",
   irc:"IRC §§ 1221, 1222, 1091", form:"Schedule D / Form 8949",
   desc:"Individual stocks, ETFs, mutual funds in taxable accounts.",
   taxNote:"LTCG rates (0/15/20%) if held 12+ months. STCG as ordinary income. Each lot has its own holding period and basis.",
   planning:"Tax-loss harvesting — offset gains with losses (watch 30-day wash sale rule). Specific ID cost basis (highest cost first to minimize gains). Hold 12+ months for preferential rates. Donate appreciated shares to charity.",
   deprec:false},
  {v:"qsbs",           l:"QSBS (Startup Equity)",   cat:"equity",
   irc:"IRC § 1202",  form:"Schedule D",
   desc:"Qualified Small Business Stock. Up to 100% gain exclusion.",
   taxNote:"100% of gain excluded from federal tax (up to $10M or 10× basis) if acquired after 9/27/2010, held 5+ years, C-Corp with ≤ $50M assets at issuance.",
   planning:"Confirm QSBS eligibility before sale. Consider rolling gain into new QSBS (§ 1045 rollover within 60 days). State tax may still apply (CA does not conform).",
   deprec:false},
  {v:"crypto",         l:"₿ Cryptocurrency",            cat:"crypto",
   irc:"Notice 2014-21, Rev. Rul. 2023-14", form:"Form 8949",
   desc:"Bitcoin, Ethereum, and other digital assets treated as property.",
   taxNote:"Every sale, exchange, or use to buy goods is a taxable event. LTCG if held 12+ months. Staking/mining rewards: ordinary income at FMV when received.",
   planning:"FIFO vs Specific ID for cost basis — specific ID often reduces gains. Track every transaction. DeFi/staking creates ordinary income. Consider tax-loss harvesting in down markets.",
   deprec:false},

  // Retirement
  {v:"401k_trad",      l:"Traditional 401(k)",       cat:"retirement",
   irc:"IRC § 401(k)", form:"Form 1099-R on distribution",
   desc:"Employer-sponsored pre-tax retirement plan.",
   taxNote:"Contributions pre-tax. Growth tax-deferred. Distributions taxed as ordinary income. 10% penalty if withdrawn before 59½ (exceptions exist). RMDs at age 73.",
   planning:`Maximize contributions ($${US_LIMITS.k401.toLocaleString("en-US")} in ${US_TAX_YEAR}; $${(US_LIMITS.k401 + US_LIMITS.k401CatchUp50).toLocaleString("en-US")} if 50+). Mega backdoor Roth if plan allows after-tax contributions. Roth conversions in low-income years.`,
   deprec:false},
  {v:"roth_ira",       l:"Roth IRA / Roth 401(k)",   cat:"retirement",
   irc:"IRC § 408A",   form:"Form 5498",
   desc:"After-tax retirement account. Tax-free growth and withdrawals.",
   taxNote:"Contributions are after-tax (not deductible). Qualified distributions are completely tax-free. No RMDs for Roth IRA. Roth 401(k) has RMDs (roll to Roth IRA to avoid).",
   planning:`Backdoor Roth IRA if income too high for direct contribution ($${US_LIMITS.rothPhaseOutSingle[0]/1000}K–$${US_LIMITS.rothPhaseOutSingle[1]/1000}K single for ${US_TAX_YEAR}). Roth conversions in low-income years. Best account for high-growth assets.`,
   deprec:false},
  {v:"hsa",            l:"Health Savings Account",    cat:"retirement",
   irc:"IRC § 223",    form:"Form 8889",
   desc:"Triple tax-advantaged account for medical expenses.",
   taxNote:"Contributions deductible. Growth tax-free. Qualified medical withdrawals tax-free. After 65: non-medical withdrawals taxed as ordinary income (no penalty).",
   planning:`Max HSA ($${US_LIMITS.hsaSelf.toLocaleString("en-US")} individual / $${US_LIMITS.hsaFamily.toLocaleString("en-US")} family ${US_TAX_YEAR}). Invest for long-term growth — pay medical expenses out-of-pocket and reimburse yourself later. Effectively a stealth IRA.`,
   deprec:false},

  // Business
  {v:"business",       l:"Business Interest",         cat:"business",
   irc:"IRC §§ 702, 1014, 1202", form:"Schedule K-1",
   desc:"Ownership in LLC, S-Corp, C-Corp, or partnership.",
   taxNote:"Pass-through: income/loss flows to personal return. C-Corp: double taxation on dividends. QSBS exclusion for qualifying C-Corp shares.",
   planning:"S-Corp salary vs. distributions planning to minimize SE tax. § 199A QBI deduction (up to 20%). Estate planning with step-up in basis (§ 1014).",
   deprec:false},

  // Other
  {v:"cash_equiv",     l:"Cash / Money Market",       cat:"cash",
   irc:"IRC § 61(a)(4)", form:"1099-INT",
   desc:"Savings accounts, CDs, money market funds, T-bills.",
   taxNote:"Interest taxed as ordinary income. Treasury/US Govt interest is state-exempt. Municipal bond interest is federal-exempt.",
   planning:"High-Yield Savings or T-bills for short-term. I-Bonds for inflation hedge (defer tax up to 30 years). Consider tax-exempt municipal bonds if in 24%+ bracket.",
   deprec:false},
  {v:"other_asset",    l:"Other Asset",               cat:"other",
   irc:"IRC § 1221",   form:"Schedule D",
   desc:"Collectibles, vehicles, other personal property.",
   taxNote:"Collectibles: max 28% LTCG rate (coins, art, wine, antiques). Vehicles depreciate — not an investment. Personal property losses are non-deductible.",
   planning:"Collectibles are taxed at max 28% even if in lower bracket. Document provenance and insurance appraisals for estate purposes.",
   deprec:false},
  // 3-nov-2026: vehículo como tipo propio, para que el Dashboard y Mi futuro lo
  // deprecien (antes iba como "Other Asset" y se proyectaba como si no perdiera valor).
  {v:"vehicle",        l:"Vehicle",                   cat:"other",
   irc:"IRC § 165(c)",  form:"—",
   desc:"Car, truck or motorcycle for personal use.",
   taxNote:"Personal-use vehicles lose value every year and a loss on sale is not deductible. Business use: depreciation or standard mileage on Schedule C.",
   planning:"Treat it as a cost, not an investment. Keep the auto loan short and the payment under 10% of take-home pay.",
   deprec:false},
];

const LIAB_TYPES = [
  {v:"mortgage",       l:"Mortgage (Primary/Secondary)", deductible:true,
   irc:"IRC § 163(h)", note:"Interest deductible on first $750K of acquisition debt (post-12/15/2017 loans). Deduct via Schedule A if itemizing."},
  {v:"heloc",          l:"HELOC / Home Equity Loan",     deductible:"conditional",
   irc:"IRC § 163(h)(3)", note:"ONLY deductible if funds used to buy, build, or substantially improve the home. NOT deductible for debt consolidation, cars, or personal expenses."},
  {v:"student_loan",   l:"Student Loan",                 deductible:true,
   irc:"IRC § 221",    note:"Up to $2,500/yr above-the-line deduction. Phases out $75K–$90K AGI (single). No deduction if claimed as dependent or MFS."},
  {v:"investment_margin",l:"Investment Margin Loan",     deductible:true,
   irc:"IRC § 163(d)", note:"Investment interest expense deductible up to net investment income. Excess carries forward. File Form 4952. NOT deductible against LTCG/qualified dividends."},
  {v:"business_loan",  l:"Business Loan",               deductible:true,
   irc:"IRC § 163(j)", note:"Business interest generally deductible (subject to § 163(j) 30% ATI limitation for large businesses). Deduct on Schedule C."},
  {v:"auto",           l:"Auto Loan",                    deductible:false,
   irc:"IRC § 163(h)(2)(A)", note:"Personal auto loan interest is NOT deductible. Business use portion deductible via actual expense method or mileage on Schedule C."},
  {v:"credit_card",    l:"Credit Card",                  deductible:false,
   irc:"IRC § 163(h)(2)(A)", note:"Consumer/personal credit card interest is NOT deductible (since 1986 Tax Reform Act). Business credit card interest deductible on Schedule C."},
  {v:"other_debt",     l:"Other Personal Debt",          deductible:false,
   irc:"IRC § 163(h)",       note:"Personal interest is not deductible."},
];

// ─── Design Tokens ────────────────────────────────────────────────────────────
const T = {
  bg:"var(--fp-bg)", bg2:"var(--fp-card)", bg3:"var(--fp-raised)", card:"var(--fp-card)",
  border:"rgba(var(--fp-ink),0.06)", borderL:"rgba(var(--fp-ink),0.1)",
  tx:"var(--fp-txt)", tx2:"var(--fp-txt2)", tx3:"var(--fp-txt3)",
  gn:"#00c805", gnB:"rgba(0,200,5,0.08)",
  rd:"#ff5000", rdB:"rgba(255,80,0,0.06)",
  bl:"#3b82f6", pr:"#3b82f6", or:"#f59e0b", cy:"#94a3b8",
  ch:["#00c805","#3b82f6","#64748b","#94a3b8","#475569","#b4bfcc","#334155","#7a8699"],
};
const fm  = (n) => `$${Math.round(n||0).toLocaleString("en-US")}`;
const pct = (n) => `${((n||0)*100).toFixed(1)}%`;

// ─── Sub-components ───────────────────────────────────────────────────────────
const Label = ({c,children}) => (
  <div style={{fontSize:11,fontWeight:700,color:c||T.tx3,letterSpacing:1,marginBottom:4}}>{children}</div>
);
const Field = ({l, value, onChange, type="number", placeholder, hint, options}) => (
  <div style={{marginBottom:14}}>
    <Label>{l}</Label>
    {options
      ? <select value={value||""} onChange={e=>onChange(e.target.value)}
          style={{width:"100%",background:T.bg3,border:`1px solid ${T.border}`,borderRadius:8,padding:"10px 12px",color:T.tx,fontSize:13,outline:"none"}}>
          {options.map(o=><option key={o.v} value={o.v}>{o.l}</option>)}
        </select>
      : type === "number"
        ? <NumberInput value={value??""} onChange={v=>onChange(v===""?"":String(v))} placeholder={placeholder||"0"}
            style={{width:"100%",background:T.bg3,border:`1px solid ${T.border}`,borderRadius:8,padding:"10px 12px",color:T.tx,fontSize:13,outline:"none"}}/>
        : <input type={type} value={value??""} onChange={e=>onChange(e.target.value)} placeholder={placeholder||"0"}
            style={{width:"100%",background:T.bg3,border:`1px solid ${T.border}`,borderRadius:8,padding:"10px 12px",color:T.tx,fontSize:13,outline:"none"}}/>
    }
    {hint && <div style={{fontSize:11,color:T.tx3,marginTop:3,lineHeight:1.5}}>{hint}</div>}
  </div>
);
const InfoBox = ({color=T.bl, children}) => (
  <div style={{background:`${color}10`,border:`1px solid ${color}25`,borderRadius:8,
               padding:"10px 14px",fontSize:12,color:T.tx2,lineHeight:1.8,marginTop:8}}>
    {children}
  </div>
);
const Pill = ({color,children}) => (
  <span style={{background:`${color}20`,color,fontSize:11,fontWeight:700,padding:"2px 8px",borderRadius:999,marginLeft:4}}>{children}</span>
);

// ─── Depreciation Calculator ──────────────────────────────────────────────────
function calcDepreciation(costBasis, land, years) {
  const depreciableBasis = Math.max(0, costBasis - land);
  const annualDeprec     = depreciableBasis / years;
  return { annualDeprec, depreciableBasis };
}

// ─── Asset Detail Panel ───────────────────────────────────────────────────────
function AssetDetail({ asset }) {
  const info = ASSET_TYPES.find(t => t.v === asset.tp) || ASSET_TYPES[0];
  const gain = (asset.va || 0) - (asset.vc || 0);
  const gainPct = asset.vc > 0 ? gain / asset.vc : 0;

  const deprec = info.deprec
    ? calcDepreciation(asset.vc || 0, asset.landValue || 0, info.deprecYears)
    : null;

  const totalDeprec = deprec
    ? deprec.annualDeprec * (asset.yearsHeld || 0)
    : 0;

  // Net gain after depreciation recapture estimate
  const recaptureGain    = Math.min(totalDeprec, gain);
  const preferentialGain = Math.max(0, gain - recaptureGain);

  // § 121 exclusion for primary residence
  const exclusion121 = asset.tp === "primary_home"
    ? Math.min(gain, asset.filingStatus === "mfj" ? C.PRIMARY_EXCLUSION_MFJ : C.PRIMARY_EXCLUSION_SINGLE)
    : 0;

  // NIIT
  const niit = gain > 0 && (asset.magi || 0) > C.NIIT_THRESHOLD_SINGLE
    ? Math.round(Math.min(gain, (asset.magi || 0) - C.NIIT_THRESHOLD_SINGLE) * C.NIIT_RATE)
    : 0;

  return (
    <div style={{borderTop:`1px solid ${T.border}`,padding:"16px 18px",background:T.bg2}}>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16,marginBottom:16}}>
        <div>
          <div style={{fontSize:12,fontWeight:700,color:T.pr,marginBottom:6}}>IRS Tax Treatment</div>
          <div style={{fontSize:12,color:T.tx2,lineHeight:1.7}}>{info.taxNote}</div>
          <div style={{fontSize:11,color:T.tx3,marginTop:4}}>Ref: <em>{info.irc}</em> | Form: <em>{info.form}</em></div>
        </div>
        <div>
          <div style={{fontSize:12,fontWeight:700,color:T.gn,marginBottom:6}}>Planning Opportunities</div>
          <div style={{fontSize:12,color:T.tx2,lineHeight:1.7}}>{info.planning}</div>
        </div>
      </div>

      {/* Gain analysis */}
      {gain !== 0 && (
        <div style={{background:T.bg3,borderRadius:10,padding:14,marginBottom:12}}>
          <div style={{fontSize:12,fontWeight:700,color:T.tx2,marginBottom:10}}>Gain / Loss Analysis</div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(110px,1fr))",gap:8}}>
            <div><div style={{fontSize:11,color:T.tx3}}>COST BASIS</div><div style={{fontSize:14,fontWeight:700,color:T.tx2}}>{fm(asset.vc||0)}</div></div>
            <div><div style={{fontSize:11,color:T.tx3}}>CURRENT VALUE</div><div style={{fontSize:14,fontWeight:700,color:T.gn}}>{fm(asset.va||0)}</div></div>
            <div><div style={{fontSize:11,color:T.tx3}}>UNREALIZED GAIN</div><div style={{fontSize:14,fontWeight:700,color:gain>=0?T.gn:T.rd}}>{fm(gain)}</div></div>
            {totalDeprec > 0 && <div><div style={{fontSize:11,color:T.tx3}}>DEPREC. TAKEN</div><div style={{fontSize:14,fontWeight:700,color:T.or}}>{fm(totalDeprec)}</div></div>}
            {exclusion121 > 0 && <div><div style={{fontSize:11,color:T.tx3}}>§121 EXCLUSION</div><div style={{fontSize:14,fontWeight:700,color:T.gn}}>{fm(exclusion121)}</div></div>}
            {niit > 0 && <div><div style={{fontSize:11,color:T.rd}}>NIIT (3.8%)</div><div style={{fontSize:14,fontWeight:700,color:T.rd}}>{fm(niit)}</div></div>}
          </div>

          {info.deprec && totalDeprec > 0 && gain > 0 && (
            <InfoBox color={T.or}>
              <strong>§ 1250 Unrecaptured Depreciation:</strong> {fm(recaptureGain)} of your gain is taxed at max 25% (unrecaptured § 1250 gain).
              The remaining {fm(preferentialGain)} qualifies for preferential LTCG rates (0/15/20%).
              Consider § 1031 exchange to defer BOTH the recapture AND the capital gain.
            </InfoBox>
          )}
          {exclusion121 > 0 && (
            <InfoBox color={T.gn}>
              <strong>§ 121 Exclusion:</strong> Up to {fm(exclusion121)} of gain is excluded from tax.
              {gain > exclusion121 ? ` Taxable gain: ${fm(gain - exclusion121)}.` : " Entire gain is excluded."}
              Requirements: owned and used as primary residence for 2 of last 5 years.
            </InfoBox>
          )}
        </div>
      )}

      {/* Depreciation schedule for rental */}
      {info.deprec && deprec && (
        <div style={{background:T.bg3,borderRadius:10,padding:14,marginBottom:12}}>
          <div style={{fontSize:12,fontWeight:700,color:T.cy,marginBottom:10}}>Depreciation Schedule (IRC § 168)</div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))",gap:8}}>
            <div><div style={{fontSize:11,color:T.tx3}}>DEPRECIABLE BASIS</div><div style={{fontSize:14,fontWeight:700,color:T.cy}}>{fm(deprec.depreciableBasis)}</div><div style={{fontSize:11,color:T.tx3}}>building value (excl. land)</div></div>
            <div><div style={{fontSize:11,color:T.tx3}}>ANNUAL DEDUCTION</div><div style={{fontSize:14,fontWeight:700,color:T.gn}}>{fm(deprec.annualDeprec)}/yr</div><div style={{fontSize:11,color:T.tx3}}>{info.deprecYears} yr straight-line</div></div>
            <div><div style={{fontSize:11,color:T.tx3}}>MONTHLY DEDUCTION</div><div style={{fontSize:14,fontWeight:700,color:T.gn}}>{fm(deprec.annualDeprec/12)}/mo</div></div>
            {asset.yearsHeld > 0 && <div><div style={{fontSize:11,color:T.tx3}}>TOTAL DEPREC. TAKEN</div><div style={{fontSize:14,fontWeight:700,color:T.or}}>{fm(totalDeprec)}</div><div style={{fontSize:11,color:T.tx3}}>({asset.yearsHeld} years)</div></div>}
          </div>
          <InfoBox color={T.cy}>
            <strong>Cost Segregation Study:</strong> Reclassify components to 5/7/15-year property for accelerated depreciation.
            Typical result: 20–40% of building cost accelerated to Year 1 via bonus depreciation (100%, permanent since the 2025 OBBBA).
            Best for properties valued above $1M — ROI is typically 10×–20× the study cost.
          </InfoBox>
        </div>
      )}

      {/* Crypto specific */}
      {asset.tp === "crypto" && (
        <InfoBox color={T.or}>
          <strong>Crypto Tax Rules (IRS Notice 2014-21):</strong><br/>
          • Every sale, swap, or use to purchase is a taxable event (report on Form 8949)<br/>
          • Staking/mining rewards: ordinary income at FMV when received, then new basis<br/>
          • Hard forks & airdrops: ordinary income at FMV on receipt (Rev. Rul. 2023-14)<br/>
          • DeFi: every swap is a taxable event — track each transaction<br/>
          • Cost basis methods: FIFO (default), HIFO (highest cost = lowest gain), Specific ID<br/>
          • Consider tax-loss harvesting — crypto has no wash sale rule (currently; legislation pending)
        </InfoBox>
      )}

      {/* QSBS */}
      {asset.tp === "qsbs" && (
        <InfoBox color={T.gn}>
          <strong>QSBS § 1202 Checklist:</strong><br/>
          • Acquired from original issuance (not secondary market)<br/>
          • Held for 5+ years (clock starts at acquisition)<br/>
          • C-Corporation (not S-Corp, LLC, or partnership)<br/>
          • Company had &lt; $50M in assets at issuance<br/>
          • Active business in qualifying industry (no professional services, hotels, finance)<br/>
          • Exclusion: 100% of gain up to $10M or 10× basis (federal only — California does NOT conform)
        </InfoBox>
      )}
    </div>
  );
}

// ─── Empty Form ───────────────────────────────────────────────────────────────
const EMPTY_ASSET = {
  n:"", tp:"stocks_etf", vc:0, va:0, landValue:0, yearsHeld:0,
  monthlyIncome:0, filingStatus:"single", magi:0, notes:"",
};
const EMPTY_LIAB = {
  n:"", tp:"mortgage", mt:0, pg:0, ts:0, notes:"",
};

// ─── Main Component ───────────────────────────────────────────────────────────
export default function AssetsModuleUS({ inversiones = [], deudas = [], onUpdateAssets, onUpdateLiabs, initialTab = "assets" , plan, onUpgrade}) {
  const [tab,       setTab]       = useState(initialTab);
  const [busqueda, setBusqueda] = useState("");
  const [showForm,  setShowForm]  = useState(null); // "asset" | "liab" | null
  const [form,      setForm]      = useState(EMPTY_ASSET);
  const [formL,     setFormL]     = useState(EMPTY_LIAB);
  const [editing,   setEditing]   = useState(null);
  const [expanded,  setExpanded]  = useState(null);

  const sf  = (k,v) => setForm(p=>({...p,[k]:parseFloat(v)||0}));
  const sfS = (k,v) => setForm(p=>({...p,[k]:v}));
  const sfL = (k,v) => setFormL(p=>({...p,[k]:typeof v==="string"?v:parseFloat(v)||0}));

  const assetInfo = (v) => ASSET_TYPES.find(t=>t.v===v)||ASSET_TYPES[0];
  const liabInfo  = (v) => LIAB_TYPES.find(t=>t.v===v)||LIAB_TYPES[0];

  // ── Asset Totals ────────────────────────────────────────────────────────
  const totals = useMemo(() => {
    const byCategory = {};
    let totalValue=0, totalBasis=0, totalGain=0, annualIncome=0, totalDeprec=0;
    inversiones.forEach(a => {
      // 02-ago-2026 — sim:false no se respetaba acá: los activos apagados
      // seguían sumando al patrimonio total, a las ganancias y a la
      // depreciación. La regla es la misma en las dos jurisdicciones: lo
      // apagado no existe para ningún cálculo.
      if (a.sim === false) return;
      const info = assetInfo(a.tp);
      const va = a.va||0, vc = a.vc||0;
      totalValue  += va; totalBasis += vc;
      totalGain   += va - vc;
      annualIncome+= (a.monthlyIncome||0)*12;
      const cat = info.cat || "other";
      byCategory[cat] = (byCategory[cat]||0) + va;
      if(info.deprec) {
        const d = calcDepreciation(vc, a.landValue||0, info.deprecYears);
        totalDeprec += d.annualDeprec * (a.yearsHeld||0);
      }
    });
    const gainPct = totalBasis > 0 ? totalGain/totalBasis : 0;
    return { totalValue, totalBasis, totalGain, gainPct, annualIncome, byCategory, totalDeprec };
  }, [inversiones]);

  // ── Liability Totals ────────────────────────────────────────────────────
  const liabTotals = useMemo(() => {
    let total=0, deductible=0, monthlyPayments=0;
    deudas.forEach(d => {
      // 27-sep-2026 — Sin estos dos filtros, una deuda apagada seguia
      // sumando saldo y cuota, y una ya saldada (mt: 0, lo que deja 'Mark as
      // paid') dejaba de sumar saldo pero seguia sumando su cuota mensual.
      if (d.sim === false) return;
      const saldo = d.mt || 0;
      if (saldo <= 0) return;
      const info = liabInfo(d.tp);
      total += saldo;
      monthlyPayments += d.pg||0;
      if(info.deductible === true) deductible += saldo;
    });
    return { total, deductible, monthlyPayments, netWorth: totals.totalValue - total };
  }, [deudas, totals.totalValue]);

  const saveAsset = () => {
    const list = editing!==null
      ? inversiones.map((x,i)=>i===editing?{...form}:x)
      : [...inversiones,{...form}];
    onUpdateAssets(list);
    setShowForm(null); setEditing(null); setForm(EMPTY_ASSET);
  };
  const saveLiab = () => {
    const list = editing!==null
      ? deudas.map((x,i)=>i===editing?{...formL}:x)
      : [...deudas,{...formL}];
    onUpdateLiabs(list);
    setShowForm(null); setEditing(null); setFormL(EMPTY_LIAB);
  };
  const removeAsset = (i) => { confirmar("Remove this asset?").then((ok) => { if (ok) onUpdateAssets(inversiones.filter((_,j)=>j!==i)); }); };
  const removeLiab  = (i) => { confirmar("Remove this liability?").then((ok) => { if (ok) onUpdateLiabs(deudas.filter((_,j)=>j!==i)); }); };

  const selType = assetInfo(form.tp);
  const CAT_COLORS = {real_estate:T.or, equity:T.gn, crypto:T.cy, retirement:T.pr, business:T.bl, cash:T.tx2, other:T.tx3};
  const CAT_LABELS = {real_estate:"Real Estate", equity:"Equities", crypto:"Crypto", retirement:"Retirement", business:"Business", cash:"Cash", other:"Other"};

  return (
    <div>
      {/* Header */}
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:24}}>
        <div>
          <h2 style={{fontSize:22,fontWeight:700,margin:"0 0 4px"}}>Assets & Liabilities</h2>
          <p style={{color:T.tx3,fontSize:12,margin:0}}>Net Worth · Cost Basis · Depreciation · Tax Planning — {US_TAX_YEAR}</p>
        </div>
        <div style={{display:"flex",gap:8}}>
          <button onClick={()=>{setForm(EMPTY_ASSET);setEditing(null);setShowForm("asset")}}
            style={{background:`linear-gradient(135deg,${T.gn},#00a804)`,color:"#000",border:"none",padding:"10px 18px",borderRadius:10,cursor:"pointer",fontWeight:700,fontSize:13}}>
            + Add Asset
          </button>
          <button onClick={()=>{setFormL(EMPTY_LIAB);setEditing(null);setShowForm("liab")}}
            style={{background:T.bg3,color:T.tx2,border:`1px solid ${T.border}`,padding:"10px 18px",borderRadius:10,cursor:"pointer",fontWeight:700,fontSize:13}}>
            + Add Liability
          </button>
          {/* 01-sep-2026: exports que la version US no tenia. Assets y
              Liabilities van por separado porque son dos tablas distintas. */}
          <button onClick={()=>exportPatrimonioPDF(inversiones.filter(x=>x.sim!==false), [], 1, true)}
            title="Download net worth PDF"
            style={{background:"#e64800",color:"#fff",border:"none",padding:"10px 18px",borderRadius:10,cursor:"pointer",fontWeight:700,fontSize:13}}>
            Assets PDF
          </button>
          <button onClick={()=>exportDeudasPDF(deudas.filter(x=>x.sim!==false), inversiones, [], 1, true)}
            title="Download debts PDF with suggested payoff order"
            style={{background:"#e64800",color:"#fff",border:"none",padding:"10px 18px",borderRadius:10,cursor:"pointer",fontWeight:700,fontSize:13}}>
            Debts PDF
          </button>
          <button onClick={()=>exportInversionesExcel(inversiones.filter(x=>x.sim!==false), [], 1, true)}
            title="Download assets Excel"
            style={{background:"#00a804",color:"#fff",border:"none",padding:"10px 18px",borderRadius:10,cursor:"pointer",fontWeight:700,fontSize:13}}>
            Assets XLS
          </button>
          <button onClick={()=>exportDeudasExcel(deudas.filter(x=>x.sim!==false), inversiones, [], 1, true)}
            title="Download debts Excel"
            style={{background:"#00a804",color:"#fff",border:"none",padding:"10px 18px",borderRadius:10,cursor:"pointer",fontWeight:700,fontSize:13}}>
            Debts XLS
          </button>
        </div>
      </div>

      {/* Net Worth Hero */}
      <div style={{background:`radial-gradient(ellipse at 20% 0%,rgba(0,200,5,.06),transparent 60%)`,border:`1px solid ${T.border}`,borderRadius:12,padding:24,marginBottom:16}}>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))",gap:12}}>
          {[
            {l:"Total Assets",     v:fm(totals.totalValue),   c:T.gn},
            {l:"Total Liabilities",v:fm(liabTotals.total),    c:T.rd},
            {l:"Net Worth",        v:fm(liabTotals.netWorth),  c:liabTotals.netWorth>=0?T.gn:T.rd},
            {l:"Unrealized Gain",  v:fm(totals.totalGain),     c:totals.totalGain>=0?T.gn:T.rd},
            {l:"Annual Income",    v:fm(totals.annualIncome),  c:T.cy},
            {l:"Debt/Asset Ratio", v:totals.totalValue>0?pct(liabTotals.total/totals.totalValue):"0%",
             c:totals.totalValue>0&&liabTotals.total/totals.totalValue<0.3?T.gn:T.or},
          ].map(k=>(
            <div key={k.l} style={{textAlign:"center"}}>
              <div style={{fontSize:11,color:T.tx3,letterSpacing:1}}>{k.l}</div>
              <div style={{fontSize:18,fontWeight:700,color:k.c,marginTop:4,fontFamily:"monospace"}}>{k.v}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Category breakdown */}
      {inversiones.length > 0 && (
        <div style={{background:T.card,border:`1px solid ${T.border}`,borderRadius:12,padding:16,marginBottom:16}}>
          <div style={{fontSize:12,fontWeight:700,color:T.tx3,marginBottom:10}}>ALLOCATION BY CATEGORY</div>
          <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
            {Object.entries(totals.byCategory).sort((a,b)=>b[1]-a[1]).map(([cat,val])=>{
              const pct_ = totals.totalValue>0?(val/totals.totalValue*100):0;
              const color = CAT_COLORS[cat]||T.tx3;
              return(
                <div key={cat} style={{flex:1,minWidth:120}}>
                  <div style={{display:"flex",justifyContent:"space-between",fontSize:12,marginBottom:3}}>
                    <span style={{color}}>{CAT_LABELS[cat]||cat}</span>
                    <span style={{color:T.tx3}}>{pct_.toFixed(0)}%</span>
                  </div>
                  <div style={{height:6,background:T.bg3,borderRadius:3,overflow:"hidden"}}>
                    <div style={{height:"100%",width:pct_+"%",background:color,borderRadius:3}}/>
                  </div>
                  <div style={{fontSize:11,color:T.tx3,marginTop:2}}>{fm(val)}</div>
                </div>
              );
            })}
          </div>
          {/* Concentration warning */}
          {(() => {
            const max = Object.entries(totals.byCategory).sort((a,b)=>b[1]-a[1])[0];
            if(max && totals.totalValue>0 && max[1]/totals.totalValue > 0.50) return(
              <InfoBox color={T.or}>
                <strong>Concentration Risk:</strong> {CAT_LABELS[max[0]]||max[0]} represents {(max[1]/totals.totalValue*100).toFixed(0)}% of your portfolio.
                A diversified wealth plan targets no single asset class above 40–50%.
                Consider rebalancing via tax-efficient strategies (§ 1031 exchange for real estate, tax-loss harvesting for equities).
              </InfoBox>
            );
            return null;
          })()}
        </div>
      )}

      {/* Tab toggle */}
      <div style={{display:"flex",gap:4,marginBottom:16,background:T.bg3,borderRadius:10,padding:3}}>
        {[{id:"assets",l:`Assets (${inversiones.length})`},{id:"liabilities",l:`Liabilities (${deudas.length})`}].map(t=>(
          <button key={t.id} onClick={()=>setTab(t.id)}
            style={{flex:1,padding:"8px",borderRadius:8,border:"none",cursor:"pointer",fontSize:13,fontWeight:600,
                    background:tab===t.id?T.card:"transparent",color:tab===t.id?T.tx:T.tx3}}>
            {t.l}
          </button>
        ))}
      </div>

      {/* ════ ASSETS ════ */}
      {tab === "assets" && (
        inversiones.length === 0
          ? <div style={{padding:48,textAlign:"center",color:T.tx3,background:T.card,border:`1px solid ${T.border}`,borderRadius:12}}>
              <div style={{fontSize:36,marginBottom:12}}></div>
              <div style={{fontSize:15,fontWeight:700,color:T.tx2,marginBottom:6}}>No assets yet</div>
              <div style={{fontSize:13,marginBottom:20}}>Add real estate, stocks, retirement accounts, crypto, and other assets with full IRS tax analysis.</div>
              <button onClick={()=>{setForm(EMPTY_ASSET);setShowForm("asset")}} style={{background:T.gn,color:"#000",border:"none",padding:"12px 28px",borderRadius:10,cursor:"pointer",fontWeight:700}}>+ Add First Asset</button>
            </div>
          : <div style={{display:"flex",flexDirection:"column",gap:8}}>
              {/* 02-ago-2026 — barra + buscador + agrupamiento, igual que la
                  versión Colombia. Se agrupa por CATEGORÍA de activo, que es la
                  lectura de concentración: en qué está puesta la plata. */}
              {(() => {
                const g = {};
                inversiones.filter(a => a.sim !== false).forEach(a => {
                  const k = (assetInfo(a.tp).cat || "other"); g[k] = (g[k] || 0) + (a.va || 0);
                });
                const datos = Object.entries(g).map(([name, value]) => ({ name, value })).filter(d => d.value > 0);
                if (datos.length < 2) return null;
                const tot = datos.reduce((s, d) => s + d.value, 0);
                const PAL = ["#00c805","#3b82f6","#64748b","#94a3b8","#475569","#b4bfcc","#334155","#7a8699"];
                return (
                  <div style={{marginBottom:6}}>
                    <BarraComposicion datos={datos} total={tot} paleta={PAL} T={T} altura={44} />
                    <div style={{display:"flex",flexWrap:"wrap",gap:"7px 16px",marginTop:8}}>
                      {[...datos].sort((a,b)=>b.value-a.value).map((d,i)=>(
                        <span key={d.name} style={{display:"flex",alignItems:"center",gap:7,fontSize:13,color:T.txt2}}>
                          <span style={{width:10,height:10,borderRadius:3,background:PAL[i%PAL.length],flexShrink:0}}/>
                          {d.name} <strong style={{fontFamily:"monospace"}}>{((d.value/tot)*100).toFixed(0)}%</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })()}
              <BuscadorLista valor={busqueda} onChange={setBusqueda} T={T}
                total={inversiones.length}
                filtrados={filtrarPorTexto(inversiones, busqueda, ["n","nombre","tp"]).length} />
              {/* 02-ago-2026 — agrupamiento por CATEGORÍA DE ACTIVO, igual que
                  en la versión Colombia. Acá la lista son tarjetas, así que el
                  encabezado de grupo es un div y no una fila de tabla.
                  El subtotal es el VALOR: la pregunta en patrimonio es en qué
                  está puesta la plata. */}
              {(() => {
                // 02-ago-2026 — límite del plan gratuito. Los bloqueados siguen
                // contando en el patrimonio total: se quita el acceso al
                // detalle, no se falsea el número.
                const vis = separarPorLimite(filtrarPorTexto(inversiones, busqueda, ["n","nombre","tp"]), plan).visibles;
                const porCat = {};
                vis.forEach(a => {
                  // catLabel no existe en assetInfo: sin este mapa los
                  // encabezados mostrarían los nombres técnicos ("real_estate").
                  const CATS = { real_estate:"Real Estate", equity:"Stocks & Equity",
                                 retirement:"Retirement Accounts", cash:"Cash & Savings",
                                 crypto:"Crypto", business:"Business", other:"Other" };
                  const k = CATS[assetInfo(a.tp).cat] || "Other";
                  (porCat[k] = porCat[k] || []).push(a);
                });
                const grupos = Object.entries(porCat)
                  .map(([cat, its]) => ({ cat, items: its,
                    sub: its.filter(a => a.sim !== false).reduce((s, a) => s + (a.va || 0), 0) }))
                  .sort((a, b) => b.sub - a.sub);
                const tot = grupos.reduce((s, g) => s + g.sub, 0);
                return grupos.flatMap(gr => [
                  <div key={"h-" + gr.cat} style={{display:"flex",justifyContent:"space-between",alignItems:"center",
                        gap:10,flexWrap:"wrap",padding:"9px 14px",background:T.bg3,borderRadius:8,marginTop:4}}>
                    <span style={{fontSize:12,fontWeight:700,color:T.tx2}}>
                      {gr.cat} <span style={{color:T.tx3,fontWeight:500}}>· {gr.items.length}</span>
                    </span>
                    <span style={{fontSize:13,fontWeight:700,color:T.gn,fontFamily:"monospace"}}>
                      {fm(gr.sub)}
                      <span style={{color:T.tx3,fontWeight:500,marginLeft:6}}>
                        {tot > 0 ? ((gr.sub/tot)*100).toFixed(0) : 0}%
                      </span>
                    </span>
                  </div>,
                  ...gr.items.map((asset)=>{
                const idx = inversiones.indexOf(asset);
                const info = assetInfo(asset.tp);
                const gain = (asset.va||0)-(asset.vc||0);
                const open = expanded===`a${idx}`;
                const color = CAT_COLORS[info.cat]||T.tx3;
                return(
                  <div key={idx} style={{background:T.card,border:`1px solid ${T.border}`,borderRadius:12,overflow:"hidden"}}>
                    <div style={{display:"flex",alignItems:"center",gap:12,padding:"14px 18px",cursor:"pointer"}}
                         onClick={()=>setExpanded(open?null:`a${idx}`)}>
                      <div style={{flex:1}}>
                        <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
                          <span style={{fontSize:14,fontWeight:700}}>{asset.n||info.l}</span>
                          <span style={{fontSize:11,background:`${color}20`,color,padding:"2px 8px",borderRadius:999,fontWeight:600}}>{CAT_LABELS[info.cat]||info.cat}</span>
                          <span style={{fontSize:11,color:T.tx3}}>{info.form}</span>
                        </div>
                        <div style={{fontSize:12,color:T.tx3,marginTop:2}}>{info.l}</div>
                      </div>
                      <div style={{textAlign:"right",flexShrink:0}}>
                        <div style={{fontSize:16,fontWeight:700,color:T.gn,fontFamily:"monospace"}}>{fm(asset.va||0)}</div>
                        <div style={{fontSize:12,color:gain>=0?T.gn:T.rd,fontFamily:"monospace"}}>{gain>=0?"+":""}{fm(gain)}</div>
                      </div>
                      <div style={{color:T.tx3,fontSize:12}}>{open?"▲":"▼"}</div>
                    </div>
                    {open && (
                      <>
                        <AssetDetail asset={asset}/>
                        <div style={{padding:"12px 18px",borderTop:`1px solid ${T.border}`,display:"flex",gap:8}}>
                          <button onClick={()=>{setForm({...EMPTY_ASSET,...asset});setEditing(idx);setShowForm("asset")}}
                            style={{padding:"8px 16px",background:T.bg3,border:`1px solid ${T.border}`,borderRadius:8,color:T.tx2,cursor:"pointer",fontSize:12,fontWeight:600}}>Edit</button>
                          <button onClick={()=>removeAsset(idx)}
                            style={{padding:"8px 16px",background:T.rdB,border:"none",borderRadius:8,color:T.rd,cursor:"pointer",fontSize:12,fontWeight:600}}>Remove</button>
                        </div>
                      </>
                    )}
                  </div>
                );
                  }),
                ]);
              })()}
              {/* 02-ago-2026 — activos sin acceso por el plan gratuito. Siguen
                  contando en el patrimonio total. */}
              {(() => {
                const b = separarPorLimite(filtrarPorTexto(inversiones, busqueda, ["n","nombre","tp"]), plan).bloqueados;
                if (!b.length) return null;
                return <BloqueadosPorPlan cantidad={b.length}
                  monto={b.reduce((s,a)=>s+(a.va||0),0)}
                  fmt={fm} T={T} onUpgrade={onUpgrade} que="activos" />;
              })()}
            </div>
      )}

      {/* ════ LIABILITIES ════ */}
      {tab === "liabilities" && (
        deudas.length === 0
          ? <div style={{padding:48,textAlign:"center",color:T.tx3,background:T.card,border:`1px solid ${T.border}`,borderRadius:12}}>
              <div style={{fontSize:36,marginBottom:12}}></div>
              <div style={{fontSize:15,fontWeight:700,color:T.tx2,marginBottom:6}}>No liabilities yet</div>
              <button onClick={()=>{setFormL(EMPTY_LIAB);setShowForm("liab")}} style={{background:T.gn,color:"#000",border:"none",padding:"12px 28px",borderRadius:10,cursor:"pointer",fontWeight:700}}>+ Add First Liability</button>
            </div>
          : <div style={{display:"flex",flexDirection:"column",gap:8}}>
              {/* 03-ago-2026 (Santiago: "¿por qué no hay gráfico en los
                  liabilities?"). Assets tenía barra de composición; Liabilities
                  quedó como lista plana. Mismo tratamiento, midiendo sobre el
                  SALDO: es lo que dice dónde está concentrado el pasivo. */}
              {(() => {
                const NOM = { mortgage:"Mortgage", heloc:"HELOC", student_loan:"Student Loans",
                              investment_margin:"Margin Loan", business_loan:"Business Loan",
                              auto:"Auto Loans", credit_card:"Credit Cards", other_debt:"Other Debt" };
                const g = {};
                deudas.filter(d=>d.sim!==false).forEach(d=>{
                  const k = NOM[d.tp] || "Other Debt"; g[k] = (g[k]||0) + (d.mt||0);
                });
                const datos = Object.entries(g).map(([name,value])=>({name,value})).filter(d=>d.value>0);
                if (datos.length < 2) return null;
                const tot = datos.reduce((s,d)=>s+d.value,0);
                const PAL = ["#ff5000","#f59e0b","#64748b","#94a3b8","#475569","#b4bfcc","#7a8699"];
                return (
                  <div style={{marginBottom:8}}>
                    <div style={{fontSize:12,color:T.tx3,marginBottom:6,fontWeight:600}}>WHERE YOUR DEBT IS</div>
                    <BarraComposicion datos={datos} total={tot} paleta={PAL} T={T} altura={44} />
                    <div style={{display:"flex",flexWrap:"wrap",gap:"7px 16px",marginTop:8}}>
                      {[...datos].sort((a,b)=>b.value-a.value).map((d,i)=>(
                        <span key={d.name} style={{display:"flex",alignItems:"center",gap:7,fontSize:13,color:T.tx2}}>
                          <span style={{width:10,height:10,borderRadius:3,background:PAL[i%PAL.length],flexShrink:0}}/>
                          {d.name} <strong style={{fontFamily:"monospace"}}>{((d.value/tot)*100).toFixed(0)}%</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })()}
              {deudas.map((liab,idx)=>{
                const info = liabInfo(liab.tp);
                const open = expanded===`l${idx}`;
                return(
                  <div key={idx} style={{background:T.card,border:`1px solid ${T.border}`,borderRadius:12,overflow:"hidden"}}>
                    <div style={{display:"flex",alignItems:"center",gap:12,padding:"14px 18px",cursor:"pointer"}}
                         onClick={()=>setExpanded(open?null:`l${idx}`)}>
                      <div style={{flex:1}}>
                        <div style={{display:"flex",alignItems:"center",gap:8}}>
                          <span style={{fontSize:14,fontWeight:700}}>{liab.n||info.l}</span>
                          {info.deductible===true && <Pill color={T.gn}>DEDUCTIBLE</Pill>}
                          {info.deductible==="conditional" && <Pill color={T.or}>COND. DEDUCTIBLE</Pill>}
                          {info.deductible===false && <Pill color={T.tx3}>NON-DEDUCTIBLE</Pill>}
                        </div>
                        <div style={{fontSize:12,color:T.tx3,marginTop:2}}>{info.l} · {liab.ts||0}% interest</div>
                      </div>
                      <div style={{textAlign:"right",flexShrink:0}}>
                        <div style={{fontSize:16,fontWeight:700,color:T.rd,fontFamily:"monospace"}}>{fm(liab.mt||0)}</div>
                        <div style={{fontSize:12,color:T.tx3}}>{fm(liab.pg||0)}/mo payment</div>
                      </div>
                      <div style={{color:T.tx3,fontSize:12}}>{open?"▲":"▼"}</div>
                    </div>
                    {open && (
                      <div style={{borderTop:`1px solid ${T.border}`,padding:"16px 18px",background:T.bg2}}>
                        <div style={{fontSize:12,color:T.tx2,lineHeight:1.7,marginBottom:12}}>
                          <strong style={{color:info.deductible?T.gn:T.or}}>{info.irc}</strong> — {info.note}
                        </div>
                        {/* Interest cost analysis */}
                        {(liab.ts||0) > 0 && (liab.mt||0) > 0 && (
                          <div style={{background:T.bg3,borderRadius:10,padding:12,marginBottom:12}}>
                            <div style={{fontSize:12,fontWeight:700,color:T.tx2,marginBottom:8}}>Annual Interest Cost</div>
                            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8}}>
                              <div><div style={{fontSize:11,color:T.tx3}}>ANNUAL INTEREST</div><div style={{fontSize:14,fontWeight:700,color:T.rd}}>{fm((liab.mt||0)*(liab.ts||0)/100)}</div></div>
                              <div><div style={{fontSize:11,color:T.tx3}}>MONTHLY PAYMENT</div><div style={{fontSize:14,fontWeight:700,color:T.or}}>{fm(liab.pg||0)}</div></div>
                              <div><div style={{fontSize:11,color:T.tx3}}>PAYOFF (est.)</div><div style={{fontSize:14,fontWeight:700,color:T.tx2}}>{liab.pg>0?Math.ceil((liab.mt||0)/(liab.pg||1))+" mo":"—"}</div></div>
                            </div>
                          </div>
                        )}
                        <div style={{display:"flex",gap:8}}>
                          <button onClick={()=>{setFormL({...EMPTY_LIAB,...liab});setEditing(idx);setShowForm("liab")}}
                            style={{padding:"8px 16px",background:T.bg3,border:`1px solid ${T.border}`,borderRadius:8,color:T.tx2,cursor:"pointer",fontSize:12,fontWeight:600}}>Edit</button>
                          <button onClick={()=>removeLiab(idx)}
                            style={{padding:"8px 16px",background:T.rdB,border:"none",borderRadius:8,color:T.rd,cursor:"pointer",fontSize:12,fontWeight:600}}>Remove</button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
      )}

      {/* ════ ASSET FORM MODAL ════ */}
      {showForm === "asset" && (
        <div onClick={()=>setShowForm(null)} style={{position:"fixed",inset:0,background:"rgba(0,0,0,.75)",backdropFilter:"blur(8px)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000,padding:20}}>
          <div onClick={e=>e.stopPropagation()} style={{background:T.bg2,border:`1px solid ${T.borderL}`,borderRadius:12,width:"100%",maxWidth:660,maxHeight:"90vh",overflowY:"auto",padding:32}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20}}>
              <h3 style={{fontSize:18,fontWeight:700,margin:0}}>{editing!==null?"Edit":"Add"} Asset</h3>
              <button onClick={()=>setShowForm(null)} style={{background:"none",border:"none",color:T.tx3,cursor:"pointer",fontSize:18}}>✕</button>
            </div>

            {/* Type selector */}
            <div style={{marginBottom:20}}>
              <Label>Asset Type</Label>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,marginBottom:12}}>
                {ASSET_TYPES.map(t=>(
                  <button key={t.v} type="button" onClick={()=>sfS("tp",t.v)}
                    style={{padding:"9px 12px",borderRadius:10,border:`1px solid ${form.tp===t.v?(CAT_COLORS[t.cat]||T.gn):T.border}`,
                            background:form.tp===t.v?`${CAT_COLORS[t.cat]||T.gn}15`:T.bg3,cursor:"pointer",textAlign:"left",
                            color:form.tp===t.v?(CAT_COLORS[t.cat]||T.gn):T.tx2,fontSize:12,fontWeight:form.tp===t.v?700:400}}>
                    {t.l}
                  </button>
                ))}
              </div>
              <InfoBox color={CAT_COLORS[selType.cat]||T.bl}>
                <strong>{selType.form}</strong> · {selType.irc}<br/>{selType.taxNote}
              </InfoBox>
            </div>

            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
              <div style={{gridColumn:"1/-1"}}>
                <Field l="Asset Name / Description" value={form.n} onChange={v=>sfS("n",v)} type="text" placeholder={selType.l} />
              </div>
              <Field l="Cost Basis (what you paid)" value={form.vc} onChange={v=>sf("vc",v)} hint="Purchase price + all transaction costs + capital improvements." />
              <Field l="Current Market Value" value={form.va} onChange={v=>sf("va",v)} />
              {selType.deprec && <>
                <Field l="Land Value (not depreciable)" value={form.landValue} onChange={v=>sf("landValue",v)} hint="Allocate purchase price between land (non-depreciable) and building. IRS requires this separation." />
                <Field l="Years Held" value={form.yearsHeld} onChange={v=>sf("yearsHeld",v)} hint="Used to calculate total depreciation taken — relevant for § 1250 recapture on sale." />
              </>}
              {["rental_res","rental_com"].includes(form.tp) && (
                <Field l="Monthly Rental Income (gross)" value={form.monthlyIncome} onChange={v=>sf("monthlyIncome",v)} />
              )}
              {form.tp === "primary_home" && (
                <Field l="Filing Status" value={form.filingStatus}
                  onChange={v=>sfS("filingStatus",v)} type="text"
                  options={[{v:"single",l:"Single ($250K exclusion)"},{v:"mfj",l:"Married Filing Jointly ($500K)"}]} />
              )}
              {["lt_gains","st_gains","stocks_etf","crypto"].includes(form.tp) && (
                <Field l="Your MAGI (for NIIT calculation)" value={form.magi}
                  onChange={v=>sf("magi",v)} hint="NIIT (3.8%) applies if MAGI > $200K (single). Enter your estimated MAGI." />
              )}
              <div style={{gridColumn:"1/-1"}}>
                <Field l="Notes" value={form.notes} onChange={v=>sfS("notes",v)} type="text" placeholder="Brokerage, account, location, etc." />
              </div>
            </div>

            <InfoBox color={T.pr}>
              <strong>CPA Planning:</strong> {selType.planning}
            </InfoBox>

            <div style={{display:"flex",gap:12,justifyContent:"flex-end",marginTop:24}}>
              <button onClick={()=>setShowForm(null)} style={{padding:"10px 20px",background:"transparent",border:`1px solid ${T.border}`,borderRadius:10,color:T.tx2,cursor:"pointer",fontWeight:600}}>Cancel</button>
              <button onClick={saveAsset} style={{padding:"10px 24px",background:`linear-gradient(135deg,${T.gn},#00a804)`,border:"none",borderRadius:10,color:"#000",cursor:"pointer",fontWeight:700}}>
                {editing!==null?"Update":"Add Asset"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ════ LIABILITY FORM MODAL ════ */}
      {showForm === "liab" && (
        <div onClick={()=>setShowForm(null)} style={{position:"fixed",inset:0,background:"rgba(0,0,0,.75)",backdropFilter:"blur(8px)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000,padding:20}}>
          <div onClick={e=>e.stopPropagation()} style={{background:T.bg2,border:`1px solid ${T.borderL}`,borderRadius:12,width:"100%",maxWidth:560,maxHeight:"90vh",overflowY:"auto",padding:32}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20}}>
              <h3 style={{fontSize:18,fontWeight:700,margin:0}}>{editing!==null?"Edit":"Add"} Liability</h3>
              <button onClick={()=>setShowForm(null)} style={{background:"none",border:"none",color:T.tx3,cursor:"pointer",fontSize:18}}>✕</button>
            </div>

            <div style={{marginBottom:16}}>
              <Label>Liability Type</Label>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,marginBottom:12}}>
                {LIAB_TYPES.map(t=>(
                  <button key={t.v} type="button" onClick={()=>sfL("tp",t.v)}
                    style={{padding:"9px 12px",borderRadius:10,border:`1px solid ${formL.tp===t.v?T.bl:T.border}`,
                            background:formL.tp===t.v?`${T.bl}15`:T.bg3,cursor:"pointer",textAlign:"left",
                            color:formL.tp===t.v?T.bl:T.tx2,fontSize:12,fontWeight:formL.tp===t.v?700:400}}>
                    {t.l}
                  </button>
                ))}
              </div>
              {(() => {
                const li = liabInfo(formL.tp);
                return <InfoBox color={li.deductible===true?T.gn:li.deductible==="conditional"?T.or:T.tx3}>
                  <strong>{li.irc}</strong> — {li.note}
                </InfoBox>;
              })()}
            </div>

            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
              <div style={{gridColumn:"1/-1"}}>
                <Field l="Lender / Description" value={formL.n} onChange={v=>sfL("n",v)} type="text" placeholder="Chase Mortgage, Sallie Mae, etc." />
              </div>
              <Field l="Outstanding Balance" value={formL.mt} onChange={v=>sfL("mt",v)} />
              <Field l="Monthly Payment" value={formL.pg} onChange={v=>sfL("pg",v)} />
              <Field l="Interest Rate (%)" value={formL.ts} onChange={v=>sfL("ts",v)} placeholder="6.75" />
              <div style={{gridColumn:"1/-1"}}>
                <Field l="Notes" value={formL.notes} onChange={v=>sfL("notes",v)} type="text" placeholder="Loan purpose, lender, origination date, etc." />
              </div>
            </div>

            <div style={{display:"flex",gap:12,justifyContent:"flex-end",marginTop:24}}>
              <button onClick={()=>setShowForm(null)} style={{padding:"10px 20px",background:"transparent",border:`1px solid ${T.border}`,borderRadius:10,color:T.tx2,cursor:"pointer",fontWeight:600}}>Cancel</button>
              <button onClick={saveLiab} style={{padding:"10px 24px",background:`linear-gradient(135deg,${T.gn},#00a804)`,border:"none",borderRadius:10,color:"#000",cursor:"pointer",fontWeight:700}}>
                {editing!==null?"Update":"Add Liability"}
              </button>
            </div>
          </div>
        </div>
      )}

      <div style={{marginTop:16,padding:12,background:T.bg3,borderRadius:8,fontSize:11,color:T.tx3,lineHeight:1.6}}>
        <strong>Disclaimer:</strong> Tax analysis is for planning purposes. Cost basis calculations assume you provide accurate figures. § 1250 recapture, NIIT, and exclusion eligibility depend on individual circumstances. Consult a licensed CPA, CFP, or tax attorney before any sale, exchange, or major tax event.
      </div>
    
    <Disclaimer variante="general" idioma="en" T={T} compacto />
  </div>
  );
}

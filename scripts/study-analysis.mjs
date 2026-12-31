import {projectFinance} from '../public/enterprise.js';
import {scenarioMatrix} from '../public/analytics.js';
import {writeFile} from 'node:fs/promises';
const original=[
 {file:'ORLINE_Financial_Stress_Model_AR.xlsx',capital:10000000,stock:4500000,liquid:1500000,setup:1500000,otherReserve:2500000,grams:3000,contribution:65,fixed:575000,marketing:200000,oldReference:7277,paymentPct:1.5},
 {file:'ORLINE_Missing_Files_Financial_Model_Template.xlsx',capital:15000000,stock:7000000,grams:7500,contribution:80,fixed:575000,marketing:200000,oldReference:7277}
];
const checks=original.map(x=>({...x,monthlyContribution:x.grams*x.contribution,resultSeparateMarketing:x.grams*x.contribution-x.fixed-x.marketing,resultMarketingIncluded:x.grams*x.contribution-x.fixed,breakEvenSeparate:Math.ceil((x.fixed+x.marketing)/x.contribution),breakEvenIncluded:Math.ceil(x.fixed/x.contribution),paymentFeePerGram:x.paymentPct?Math.round(x.oldReference*x.paymentPct)/100:null,allocationTotal:x.liquid===undefined?null:x.stock+x.liquid+x.setup+x.otherReserve}));
const cfg={capital:15000000,capex:2000000,openingInventory:900,cost:7280,sell:7400,buyPrice:7240,volume:2000,growth:.03,fixed:350000,variable:45,marketing:100000,buyShare:.25,stockDays:7};
const report={note:'Historical editable study assumptions only; no current gold price, supplier quote, advice or projected commercial profitability. Illustrative app matrix has separately stated assumptions, not a direct estimate from the workbooks.',checks,matrixAssumptions:cfg,matrix:scenarioMatrix(cfg,projectFinance)};
if(process.argv[2])await writeFile(process.argv[2],JSON.stringify(report,null,2)+'\n',{flag:'wx'});else console.log(JSON.stringify(report,null,2));

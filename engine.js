/* Stat engine. Mechanism, race modifiers and class points copied from specs/creation-questions-stats.md sections 5, 7 and 10. */
(function(root){
"use strict";
var STATS=["STR","DEX","STA","CON","WIS","INT","CHA"];
var STAT_NAMES={STR:"Strength",DEX:"Dexterity",STA:"Stamina",CON:"Constitution",WIS:"Wisdom",INT:"Intelligence",CHA:"Charisma"};
var BASE=6,POOL=21,CAP_EXTRA=6,LCM=3465;
// section 10.2 (in STR,DEX,STA,CON,WIS,INT,CHA order; Dragon locked by WO-MATH-DRAGON-1 / t2701u, net 0).
var RACE_MOD={human:[0,0,0,0,0,0,0],dwarf:[2,-2,0,0,0,0,0],elf:[-2,1,0,0,1,0,0],orc:[3,0,0,3,-3,-3,0],tiefling:[-2,1,0,-2,0,0,3],dragon:[1,-2,0,1,1,1,-2]};
// section 10.3: subclass -> [group, stat that gets the +1]
var CLASSES=[["Warrior","Barbarian","STR"],["Warrior","Knight","CON"],["Rogue","Crook","DEX"],["Rogue","Scout","STA"],["Archer","Military","DEX"],["Archer","Hunter","WIS"],["Mage","Nature","WIS"],["Mage","Illusion","CHA"],["Mage","Necromancer","INT"]];
function allocate(lean){ // section 5: capped Sainte-Lague, exact integers, tie-break STR..CHA
 var mn=Math.min.apply(null,lean),w=lean.map(function(x){return x-mn+1;}),items=[];
 for(var i=0;i<7;i++)for(var s=0;s<CAP_EXTRA;s++)items.push([w[i]*LCM/(2*s+1),i]);
 items.sort(function(a,b){return b[0]-a[0]||a[1]-b[1];});
 var extra=[0,0,0,0,0,0,0];for(var k=0;k<POOL;k++)extra[items[k][1]]++;
 return extra.map(function(e){return BASE+e;});}
function leanOf(Q,picks){ // picks: [{q:index 0..39, a:index 0..3 into the ORIGINAL answer order}]
 var l=[0,0,0,0,0,0,0];picks.forEach(function(p){var ans=Q[p.q].a[p.a].l;STATS.forEach(function(s,i){l[i]+=ans[s]||0;});});return l;}
// t2701u (M-717312): 47 legal combos — Dwarf blocks Mage (6); Dragon blocks Archer & Rogue (5); others unrestricted (4x9=36).
function legal(race,cls){
 var c=CLASSES.filter(function(x){return x[1]===cls;})[0];
 if(!c)return false;
 if(race==="dwarf"&&c[0]==="Mage")return false;
 if(race==="dragon"&&(c[0]==="Archer"||c[0]==="Rogue"))return false;
 return true;}
function finalStats(Q,picks,race,cls){
 var q=allocate(leanOf(Q,picks)),m=RACE_MOD[race],c=CLASSES.filter(function(x){return x[1]===cls;})[0];
 var out=STATS.map(function(s,i){var qr=q[i]+m[i];return {stat:s,fromAnswers:q[i],race:m[i],cls:c&&c[2]===s?1:0,total:qr+(c&&c[2]===s?1:0),base:qr};});
 return out;}
root.Engine={STATS:STATS,STAT_NAMES:STAT_NAMES,RACE_MOD:RACE_MOD,CLASSES:CLASSES,allocate:allocate,leanOf:leanOf,finalStats:finalStats,legal:legal};
if(typeof module!=="undefined")module.exports=root.Engine;
})(typeof window!=="undefined"?window:globalThis);

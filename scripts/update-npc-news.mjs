import {execFileSync,spawnSync} from "node:child_process";
import {readdirSync} from "node:fs";

function run(command,args){return execFileSync(command,args,{encoding:"utf8",stdio:["ignore","pipe","inherit"]}).trim();}
try{
  run("python3",["scripts/update-npc-news.py"]);
  const output=readdirSync(".").find(name=>name.startsWith("ro-survivors-frontend-"));
  if(!output)throw new Error("Published game directory not found.");
  const newsFile=output+"/npc-news.json";
  run("git",["add","--",newsFile]);
  const check=spawnSync("git",["diff","--cached","--quiet"],{stdio:"ignore"});
  if(check.status===0)console.log("No news data changes.");
  else if(check.status===1){
    run("git",["config","user.name","github-actions[bot]"]);
    run("git",["config","user.email","41898282+github-actions[bot]@users.noreply.github.com"]);
    run("git",["commit","-m","Refresh daily Prontera NPC news"]);
    run("git",["push"]);
  }else throw new Error("Unable to inspect staged news changes.");
}catch(error){console.error(error.message);process.exitCode=1;}

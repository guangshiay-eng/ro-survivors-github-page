import {execFileSync} from "node:child_process";

function run(command,args){
  return execFileSync(command,args,{encoding:"utf8",stdio:["ignore","pipe","inherit"]}).trim();
}

try{
  run("python3",["scripts/update-npc-news.py"]);
  const changed=run("git",["status","--porcelain"]);
  if(!changed){console.log("No news data changes.");}
  else{
    // Stage only the generated news file without repeating the game directory here.
    const output=run("python3",["-c","from pathlib import Path; import sys; p=next(Path('.').glob('*/npc-news.json')); print(p.as_posix())"]);
    run("git",["config","user.name","github-actions[bot]"]);
    run("git",["config","user.email","41898282+github-actions[bot]@users.noreply.github.com"]);
    run("git",["add","--",output]);
    const staged=run("git",["diff","--cached","--quiet"]);
    if(staged===""){
      try{run("git",["commit","-m","Refresh daily Prontera NPC news"]);run("git",["push"]);}
      catch(error){throw error;}
    }
  }
}catch(error){console.error(error.message);process.exitCode=1;}

// Coalesce socket bursts and avoid overlapping report requests.
export function createLiveRefreshCoordinator(run) {
  let running=false, queued=false, stopped=false;
  function request(queueIfBusy=false) {
    if(stopped) return;
    if(running){ if(queueIfBusy) queued=true; return; }
    running=true;
    Promise.resolve().then(()=>{if(!stopped)return run();}).catch(()=>{}).finally(()=>{
      running=false;
      if(queued&&!stopped){queued=false;request();}
    });
  }
  return {request,stop(){stopped=true;queued=false;}};
}

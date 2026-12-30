function redirect(request,site){
  const url=new URL(request.url);
  if(!["GET","HEAD"].includes(request.method))return new Response(null,{status:403});
  let path="/"+site+url.pathname;
  if(site==="icebreaker"&&/^\/(admin|login)\/?$/.test(url.pathname))path=url.pathname.replace(/\/$/,"");
  return new Response(null,{status:302,headers:{Location:"https://eftsherpa.com"+path+url.search,"Cache-Control":"no-store"}});
}
async function protect(request,env,site,next){
  if(!env.SHERPA_ORIGIN || request.headers.get("X-Sherpa-Origin")!==env.SHERPA_ORIGIN)
    return redirect(request,site);
  const result=await next();
  const response=new Response(result.body,result);
  response.headers.set("X-Sherpa-Service",site);
  response.headers.set("Cache-Control","private, no-store");
  return response;
}
export function onRequest({request,env,next}){
  const host=new URL(request.url).hostname;
  if(["localhost","127.0.0.1","[::1]"].includes(host))return next();
  return protect(request,env,"route",next);
}

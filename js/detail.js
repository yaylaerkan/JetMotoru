/* Yüzey ayrıntısı: standart malzemeye nesne uzayında çizilen panel çizgisi, perçin, delik,
   işleme izi, ısı tavı ve kök gölgesi ekler. Doku dosyası kullanmaz; yakın planda bulanıklaşmaz. */
(function () {
  'use strict';
  const HEAD = `varying vec3 vO,vN0;varying vec2 vB;uniform float uTh,uIce,uF;uniform vec4 uQ;
  float dh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float dn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(dh(i),dh(i+vec2(1,0)),f.x),mix(dh(i+vec2(0,1)),dh(i+vec2(1,1)),f.x),f.y);}
  float ln(float d,float w,float px){return (1.-smoothstep(w,w+px*1.3,abs(d)))*clamp(w*2.5/px,0.,1.);}
  float bx(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
  float wr(float a){return a-6.2831853*floor(a/6.2831853+.5);}
  float fr(float m,vec2 p){float c=uIce*m;if(c<.02)return 0.;float n=dn(p)*.5+dn(p*2.7+3.)*.3+dn(p*7.+9.)*.2;return smoothstep(.86-c,1.-c,n)*(1.-uTh);}  // kırağı örtüsü: m yerel yatkınlık
  float sq(float d,float w,float px){return 1.-smoothstep(w,w+px*1.2,abs(d));}`;
  // Köşe rengi 2 ve üstü ise o kanat boya işaretlidir (2: sarı, 4: beyaz); termal görünümde renk farkı kapanır
  const COL = `float ip=0.;
  #ifdef USE_COLOR
  ip=step(1.5,vColor.r)+step(3.5,vColor.r);diffuseColor.rgb*=mix(vColor-ip*2.,vec3(1.),uTh);
  #endif
  `, FADE = `\n if(uF>.002)gl_FragColor.a=clamp(1.-uF+(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)*.25,0.,1.);`; // hızlanan kanat örnek maskesiyle (alphaToCoverage) saydamlaşır; sıralama gerekmez
  const PRE = `float px=length(fwidth(vO))+1e-6,ph=atan(vO.z,vO.y),rr=length(vO.yz),dAO=1.,dR=0.,dI=0.,dQ=0.,dA=1.;vec3 dC=vec3(1.),dK=vec3(.86,.44,.02);`; // dQ: boya örtüsü, dK: boya rengi
  const MARK = `if(ip>.5){dQ=smoothstep(.54,.54+px*30.+.01,vB.y);dK=ip>1.5?vec3(.80,.80,.76):vec3(.86,.44,.02);}`;
  const T = {
    // boyalı kaporta: kapı aralıkları, servis kapakları, perçin, mandal, kir; içeride ses emici delikler
    nac: `if(dot(vN0.yz,vO.yz)>0.){float L=0.,x=vO.x,s1=rr*wr(ph-.24),s2=rr*wr(ph+.24),s3=rr*wr(ph-3.14159);
      L=max(L,ln(x+.5,.0016,px)*.8);if(x>-.15){L=max(L,max(ln(s1,.002,px),ln(s2,.002,px)));L=max(L,ln(s3,.002,px));}
      float sg=ph>0.?1.:-1.;vec2 q=vec2(x-.36,rr*(abs(ph)-1.95));L=max(L,ln(bx(q,vec2(.14,.1),.03),.0016,px));vec2 q2=vec2(x-.74,rr*(abs(ph)-1.2));L=max(L,ln(bx(q2,vec2(.07,.05),.02),.0014,px));vec2 q3=vec2(x-1.45,rr*(abs(ph)-2.2));L=max(L,ln(bx(q3,vec2(.16,.07),.02),.0014,px));
      float rv=0.;float a=fract(ph*rr/.03)-.5;for(int i=0;i<5;i++){float X=i==0?-.5:i==1?-.17:i==2?.985:i==3?1.02:2.2;float dx=abs(abs(x-X)-.014);rv=max(rv,1.-smoothstep(.003,.003+px,length(vec2(a*.03,dx))));}rv*=clamp(.006/px,0.,1.);
      if(x>-.12&&x<.96){float k=fract((x+.12)/.22)-.5;float m=bx(vec2(k*.22,s3),vec2(.03,.013),.005);L=max(L,ln(m,.0018,px));dC*=mix(1.,.72,step(m,0.));}
      float d=dn(vec2(ph*34.,x*1.3))*.5+dn(vec2(ph*7.,x*3.))*.5;dC*=.9+.13*d;dR=.1*d;dC*=1.-.62*L;dC*=1.-.35*rv;
      if(uTh<.5&&abs(x-1.93)<.006+px*.5)dC*=vec3(1.05,.16,.10);}
      else if(vO.x<-.16&&vO.x>-.84){vec2 g=vec2(ph*rr,vO.x)/.0085;g.x+=.5*mod(floor(g.y),2.);float k=clamp(1.3-px/.0032,0.,1.);float h=1.-smoothstep(.22,.22+px/.0085*1.2,length(fract(g)-.5));dC*=mix(vec3(.86),vec3(1.-.75*h),k);float sm=rr*(fract(ph/2.0944+.5)-.5)*2.0944;dC*=1.-.5*max(ln(sm,.0015,px),ln(vO.x+.5,.0015,px));dR=.18;}`,
    // döküm / işlenmiş gövde
    case: `float n=dn(vec2(ph*3.,vO.x*150.))*.4+dn(vec2(ph*5.,vO.x*9.))*.3+dn(vec2(ph*160.,vO.x*160.))*.3;dR=(n-.5)*.2;dC*=.90+.17*n;float mk=clamp(1.-px/.0016,0.,1.);dC*=1.-.07*mk*(.5+.5*sin(vO.x*2400.+rr*1800.));`,
    // dönen tambur ve koni: boyuna sarı/beyaz boya çizgisi, denge taşlaması, isteğe bağlı delik sırası. uQ: adet, x, yarıçap
    drum: `float n=dn(vec2(ph*3.,vO.x*150.))*.5+dn(vec2(ph*9.,vO.x*20.))*.5;dR=(n-.5)*.2;dC*=.88+.2*n;
      if(uQ.x>.5){float k=6.2831853/uQ.x,d=length(vec2((fract(ph/k)-.5)*k*rr,vO.x-uQ.y));dC*=1.+.5*sq(d-uQ.z-.0015,.0012,px);dC*=1.-.9*(1.-smoothstep(uQ.z,uQ.z+px,d));}
      float a=sq(rr*wr(ph-.35),min(.0075,rr*.05),px),b=sq(rr*wr(ph+1.9),min(.0045,rr*.03),px)*step(.42,fract(vO.x*14.));dQ=max(a,b);if(b>a)dK=vec3(.82,.82,.78);
      float g=1.-smoothstep(.006,.006+px,length(vec2(rr*wr(ph-2.5),(fract(vO.x*9.)-.5)*.11)));dC*=1.+.55*g;dR-=.12*g;`,
    // mil: kama yivleri (uQ: adet, orta x, yarı boy, ikinci orta x), boyuna boya çizgileri, denge taşlama izleri
    shaft: `float n=dn(vec2(ph*4.,vO.x*120.));dR=(n-.5)*.12;dC*=.92+.12*n;float k=6.2831853/max(uQ.x,1.),z=1.-smoothstep(uQ.z,uQ.z+.002+px,min(abs(vO.x-uQ.y),abs(vO.x-uQ.w)));
      float v=smoothstep(.22,.30,abs(fract(ph/k)-.5));dC*=1.-.72*v*z;dR+=.2*v*z;
      float a=sq(rr*wr(ph-.35),.0065,px),b=sq(rr*wr(ph+1.75),.0055,px)*step(.5,fract(vO.x*11.));dQ=max(a,b)*(1.-z);if(b>a)dK=vec3(.82,.82,.78);
      float g=1.-smoothstep(.011,.011+px,length(vec2(rr*wr(ph-2.4),(fract(vO.x*6.)-.5)*.166)*vec2(1.,.8)));dC*=1.-.5*g;`,
    // hareket bulanıklığı tamburu: iki açık, bir koyu yay; başı dönüş yönünde keskin, kuyruğu söner. uQ: kök ve uç yarıçapı, başlangıç açısı (devir), w: kanat sayısı + kanat gölgesinin fazı (0: gölge yok)
    blur: `float s=clamp((rr-uQ.x)/max(uQ.y-uQ.x,.001),0.,1.),f=fract(ph/6.2831853+uQ.z),g=fract(f+.36),h=fract(f+.19),l=fract(f+.68);
      float a=exp(-f*8.)*smoothstep(0.,.02,f),b=exp(-g*7.)*smoothstep(0.,.02,g),d=exp(-h*5.)*smoothstep(0.,.03,h),e=exp(-l*9.)*smoothstep(0.,.02,l);
      float n=dn(vec2(rr*150.+vO.x*260.,2.))*.6+dn(vec2(rr*480.+vO.x*700.,5.))*.4;dC*=(.55+.62*n)*(1.+.95*b+.6*e-.55*d);dQ=.42*a*smoothstep(.55,.65,s);dC*=1.+.3*a;dAO=mix(.42,1.,smoothstep(0.,.45,s));dA=.7+.55*a+.5*b+.35*e+.2*d;
      if(uQ.w>1.){float w=fract(uQ.w)*6.2831853,k=cos(ph*floor(uQ.w)+w+s*7.5)*.5+.5;k*=k;float sh=smoothstep(.02,.2,s);dC*=mix(1.,.42+.86*k,sh);dA*=mix(1.,.62+.62*k,sh);}`,
    // parlatılmış dudak
    lip: `float n=dn(vec2(ph*4.,vO.x*260.))*.6+dn(vec2(ph*90.,vO.x*30.))*.4;dR=(n-.5)*.07;dC*=.95+.08*n;dI=fr(1.-.85*smoothstep(-1.045,-.9,vO.x),vec2(ph*26.,vO.x*30.+rr*30.));`,
    // spinner: doku haritası altta kalır, yalnız buz eklenir
    spin: `dI=fr(1.-.5*smoothstep(-.36,-.02,vO.x),vec2(ph*5.,vO.x*42.));`,
    // çan ağzı: segment dikişleri
    bell: `float sm=rr*(fract(ph/1.0471976+.5)-.5)*1.0471976;dC*=1.-.45*ln(sm,.0013,px);dI=fr(1.-smoothstep(-.96,-.55,vO.x),vec2(ph*26.,vO.x*26.+rr*26.));`,
    // sıcak bölge: saman sarısı → mor → mavi tav renkleri ve is
    hot: `float n=dn(vec2(ph*8.,vO.x*14.))*.6+dn(vec2(ph*30.,vO.x*50.))*.4;float h=clamp(abs(fract(vO.x*.45+.06)*2.-1.)*1.2-.1+(n-.5)*.42,0.,1.);
      vec3 tint=mix(vec3(1.18,1.04,.80),mix(vec3(.86,.62,.72),vec3(.55,.66,.95),smoothstep(.5,.85,h)),smoothstep(.25,.6,h));if(uTh<.5)dC*=mix(vec3(1.),tint,.62);dC*=.80+.32*n;dR=(n-.4)*.3;float st=dn(vec2(ph*60.,vO.x*2.));dC*=1.-.16*st;`,
    // disk: torna izleri
    disc: `float n=dn(vec2(ph*12.,rr*60.));dC*=.86+.22*n;dR=(n-.5)*.2;float mk=clamp(1.-px/.002,0.,1.);dC*=1.-.10*mk*(.5+.5*sin(rr*2100.));
      if(uQ.x>.5&&abs(vN0.x)>.5){float k=6.2831853/uQ.x,d=length(vec2((fract(ph/k)-.5)*k*rr,rr-uQ.y));dC*=1.+.5*sq(d-uQ.z-.0015,.0012,px);dC*=1.-.92*(1.-smoothstep(uQ.z,uQ.z+px,d));}
      if(uQ.x>.5){float a=sq(rr*wr(ph-.35),.006,px)*step(uQ.y+uQ.z*1.6,rr),b=1.-smoothstep(.008,.008+px,length(vec2(rr*wr(ph-2.75),rr-uQ.y-uQ.z*2.4)));dQ=max(a,b);if(b>a)dK=vec3(.82,.82,.78);}`,
    // kanat: kökte gölge, boyuna cila izi
    blade: `dAO=mix(.26,1.,smoothstep(-.02,.42,vB.y));float n=dn(vec2(vB.x*38.,vB.y*2.5))*.6+dn(vec2(vB.x*9.,vB.y*14.))*.4;dC*=.86+.24*n;dR=(n-.5)*.22;float e=smoothstep(.09,.0,vB.x);dC*=1.+.3*e;` + MARK,
    // fan: parlatılmış hücum kenarı, mat gövde
    fan: `dAO=mix(.34,1.,smoothstep(-.02,.3,vB.y));float n=dn(vec2(vB.x*60.,vB.y*5.))*.55+dn(vec2(vB.x*11.,vB.y*26.))*.45;float wv=.055+.05*vB.y,e=1.-smoothstep(wv,wv+.008,vB.x);dC*=mix(.60+.13*n,1.22,e);dR=mix(.10+.12*(n-.5),-.13,e);dC*=1.-.45*(1.-smoothstep(.0,.006,abs(vB.x-wv-.004)))*step(.02,vB.y);dI=fr(max(1.-smoothstep(.02,.34,vB.y),(1.-smoothstep(.04,.2,vB.x))*(1.-smoothstep(.25,.85,vB.y))*.85),vec2(vB.x*9.,vB.y*34.));` + MARK.replace(/\.54/g, '.76'),
    // film soğutmalı türbin kanadı: delik sıraları
    cool: `dAO=mix(.34,1.,smoothstep(-.02,.4,vB.y));float n=dn(vec2(vB.x*30.,vB.y*9.));dC*=.84+.26*n;dR=(n-.5)*.25;float h=0.;for(int i=0;i<4;i++){float X=i==0?.04:i==1?.17:i==2?.42:.66;vec2 q=vec2((vB.x-X)*.055,(fract(vB.y*13.+float(i)*.5)-.5)*.0042);h=max(h,1.-smoothstep(.0007,.0007+px,length(q)));}h*=clamp(.0022/px,0.,1.)*step(.06,vB.y)*step(vB.y,.95);dC*=1.-.8*h;` + MARK
  };
  function detail(m, type, fade) { // fade: hız arttıkça elenebilen dönen parça
    const u = { value: 0 }, F = m.userData.fade = { value: 0 }, Q = m.userData.q = { value: new THREE.Vector4() }; m.userData.th = u; m.extensions = { derivatives: true }; if (fade) m.alphaToCoverage = true;
    m.onBeforeCompile = s => {
      s.uniforms.uTh = u; s.uniforms.uIce = detail.ice; s.uniforms.uF = F; s.uniforms.uQ = Q;
      s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vO,vN0;varying vec2 vB;void main(){').replace('#include <begin_vertex>', '#include <begin_vertex>\n vO=position;vN0=normal;vB=uv;');
      s.fragmentShader = s.fragmentShader.replace('void main() {', HEAD + '\nvoid main(){').replace('#include <color_fragment>', COL + PRE + '{' + T[type] + '}\n diffuseColor.rgb*=dC;dQ*=1.-uTh;diffuseColor.rgb=mix(diffuseColor.rgb,dK,dQ);diffuseColor.a*=dA;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.60,.68,.74)*(.72+.42*dn(vO.xy*150.+vO.z*130.)),dI);').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=mix(mix(clamp(roughnessFactor+dR,.05,1.),.5,dQ),.72,dI);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor*=(1.-dI)*(1.-dQ);').replace('#include <output_fragment>', 'outgoingLight*=mix(dAO,1.,dI*.6);\n#include <output_fragment>' + (fade ? FADE : ''));
    };
    m.customProgramCacheKey = () => 'jet-' + type + (fade ? '-f' : ''); return m;
  }
  detail.ice = { value: 0 }; // bütün buzlanan yüzeylerin ortak değeri (0–1)
  window.JetDetail = detail;
})();

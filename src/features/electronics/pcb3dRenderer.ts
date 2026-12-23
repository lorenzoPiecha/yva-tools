import type { Scene, Mesh, V3 } from './pcb3dGeometry';
export type Camera={theta:number;phi:number;distance:number;orthographic?:boolean};
const dot=(a:V3,b:V3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:V3,b:V3):V3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=(a:V3):V3=>{const d=Math.hypot(...a)||1;return [a[0]/d,a[1]/d,a[2]/d];};
function multiply(a:Float32Array,b:Float32Array) {
  const c=new Float32Array(16);
  for(let col=0;col<4;col++)for(let row=0;row<4;row++)for(let k=0;k<4;k++)c[col*4+row]!+=a[k*4+row]!*b[col*4+k]!;
  return c;
}
function matrix(camera:Camera,aspect:number) {
  const {theta:t,phi:p,distance:d}=camera;
  const eye:V3=[Math.sin(t)*Math.cos(p)*d,Math.sin(p)*d,Math.cos(t)*Math.cos(p)*d];
  const z=norm(eye),x=norm(cross([0,1,0],z)),y=cross(z,x);
  const view=new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);
  // Keep the depth range close to the board to avoid flickering on thin caps and pins.
  const f=1/Math.tan(Math.PI/8),near=Math.max(.1,d*.05),far=d*8+100;
  const half=camera.distance/f;
  const proj=camera.orthographic
    ?new Float32Array([1/(half*aspect),0,0,0,0,1/half,0,0,0,0,-2/(far-near),0,0,0,-(far+near)/(far-near),1])
    :new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(far+near)/(near-far),-1,0,0,2*far*near/(near-far),0]);
  return multiply(proj,view);
}
const vertex=`
 attribute vec3 aPosition; attribute vec3 aNormal; attribute vec2 aUV; attribute vec3 aColor;
 uniform mat4 uMatrix; varying vec3 vNormal; varying vec2 vUV; varying vec3 vColor; varying vec3 vPosition;
 void main(){gl_Position=uMatrix*vec4(aPosition,1.0);vPosition=aPosition;vNormal=aNormal;vUV=aUV;vColor=aColor;}`;
const fragment=`
 precision mediump float; varying vec3 vNormal; varying vec2 vUV; varying vec3 vColor; varying vec3 vPosition;
 uniform sampler2D uTexture; uniform float uUseTexture; uniform vec3 uEye;
 void main(){vec3 srgb=mix(vColor,texture2D(uTexture,vUV).rgb*vColor,uUseTexture);
 vec3 base=pow(max(srgb,vec3(0.0)),vec3(2.2)),n=normalize(vNormal);
 vec3 light=normalize(vec3(0.4,0.85,0.5)),fill=normalize(vec3(-0.6,0.35,-0.4));
 float hemi=mix(0.48,0.76,n.y*0.5+0.5);
 float diffuse=hemi+0.42*max(dot(n,light),0.0)+0.14*max(dot(n,fill),0.0);
 vec3 halfVector=normalize(light+normalize(uEye-vPosition));
 float spec=0.055*pow(max(dot(n,halfVector),0.0),8.0);
 gl_FragColor=vec4(pow(base*diffuse+vec3(spec),vec3(1.0/2.2)),1.0);}`;
export function createPcbRenderer(canvas:HTMLCanvasElement) {
  const gl=canvas.getContext('webgl',{antialias:true,alpha:false});
  if(!gl)throw new Error('WebGL indisponível neste navegador.');
  const shader=(type:number,source:string)=>{
    const s=gl.createShader(type);if(!s)throw new Error('Falha ao iniciar o visualizador.');
    gl.shaderSource(s,source);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const msg=gl.getShaderInfoLog(s);gl.deleteShader(s);throw new Error(msg??'Falha no shader.');}
    return s;
  };
  const vs=shader(gl.VERTEX_SHADER,vertex),fs=shader(gl.FRAGMENT_SHADER,fragment),program=gl.createProgram();
  if(!program)throw new Error('Falha ao iniciar o visualizador.');
  gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error('Falha ao preparar o visualizador.');
  const attrs=['aPosition','aNormal','aUV','aColor'].map(n=>gl.getAttribLocation(program,n));
  const mat=gl.getUniformLocation(program,'uMatrix'),use=gl.getUniformLocation(program,'uUseTexture'),sampler=gl.getUniformLocation(program,'uTexture'),eye=gl.getUniformLocation(program,'uEye');
  const white=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,white);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
  type Gpu={buffers:WebGLBuffer[];count:number;texture:WebGLTexture|null};
  let gpu:Gpu[]=[];let last:Camera|null=null;
  const clear=()=>{for(const m of gpu){m.buffers.forEach(b=>gl.deleteBuffer(b));if(m.texture)gl.deleteTexture(m.texture);}gpu=[];};
  const upload=(scene:Scene,photo:HTMLCanvasElement,base:HTMLCanvasElement)=>{
    clear();
    const texture=(image:HTMLCanvasElement)=>{
      const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);return tex;
    };
    const add=(m:Mesh,img?:HTMLCanvasElement)=>{
      if(!m.positions.length)return;
      const buffers=[m.positions,m.normals,m.uv,m.colors].map(data=>{const b=gl.createBuffer();if(!b)throw new Error('Memória gráfica insuficiente.');gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);return b;});
      gpu.push({buffers,count:m.positions.length/3,texture:img?texture(img):null});
    };
    add(scene.solid);add(scene.base,base);add(scene.photo,photo);
  };
  const draw=(camera:Camera)=>{
    last=camera;const dpr=Math.min(2,window.devicePixelRatio||1),w=Math.max(1,Math.round(canvas.clientWidth*dpr)),h=Math.max(1,Math.round(canvas.clientHeight*dpr));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    gl.viewport(0,0,w,h);gl.clearColor(.055,.085,.105,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.useProgram(program);
    gl.uniformMatrix4fv(mat,false,matrix(camera,w/h));gl.uniform3f(eye,Math.sin(camera.theta)*Math.cos(camera.phi)*camera.distance,Math.sin(camera.phi)*camera.distance,Math.cos(camera.theta)*Math.cos(camera.phi)*camera.distance);gl.uniform1i(sampler,0);gl.activeTexture(gl.TEXTURE0);
    for(const m of gpu){
      gl.uniform1f(use,m.texture?1:0);gl.bindTexture(gl.TEXTURE_2D,m.texture??white);
      m.buffers.forEach((b,i)=>{const a=attrs[i]!;if(a<0)return;gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,i===2?2:3,gl.FLOAT,false,0,0);});
      gl.drawArrays(gl.TRIANGLES,0,m.count);
    }
  };
  return {upload,draw,resize:()=>{if(last)draw(last);},dispose:()=>{clear();gl.deleteTexture(white);gl.deleteProgram(program);}};
}

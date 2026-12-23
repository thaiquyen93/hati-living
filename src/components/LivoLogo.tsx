interface LivoLogoProps { className?: string; showText?: boolean; }
export function LivoLogo({className="",showText=true}:LivoLogoProps) {
  return <svg xmlns="http://www.w3.org/2000/svg" viewBox={showText?"280 145 690 940":"0 0 640 640"} className={className} width={showText?240:100} height={showText?327:100} preserveAspectRatio="xMidYMid meet" role="img" aria-label="HATI LIVING" style={{display:"block",width:"100%",height:"auto",maxWidth:showText?240:100,flexShrink:0,backgroundColor:"#fff",borderRadius:8}}>
    <image href={showText?"/hati-logo.webp":"/hati-mark.webp"} width={showText?1254:640} height={showText?1254:640}/>
  </svg>;
}
export function HatiHeaderLogo(){
  return (
    <span className="hati-header-lockup-v3" role="img" aria-label="HATI LIVING">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/hati-header-mark.png" alt="" width={30} height={40} decoding="async"/>
      <span>HATI LIVING</span>
    </span>
  );
}

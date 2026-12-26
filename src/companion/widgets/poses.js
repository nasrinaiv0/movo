import aries from '../../assets/widget/atlas_aries.webp';
import taurus from '../../assets/widget/atlas_taurus.webp';
import gemini from '../../assets/widget/atlas_gemini.webp';
import cancer from '../../assets/widget/atlas_cancer.webp';
import leo from '../../assets/widget/atlas_leo.webp';
import virgo from '../../assets/widget/atlas_virgo.webp';
import libra from '../../assets/widget/atlas_libra.webp';
import scorpio from '../../assets/widget/atlas_scorpio.webp';
import sagittarius from '../../assets/widget/atlas_sagittarius.webp';
import capricorn from '../../assets/widget/atlas_capricorn.webp';
import aquarius from '../../assets/widget/atlas_aquarius.webp';
import pisces from '../../assets/widget/atlas_pisces.webp';
export const atlases={aries,taurus,gemini,cancer,leo,virgo,libra,scorpio,sagittarius,capricorn,aquarius,pisces};
export function poseStyle(sign,pose) {
  const index=Math.max(0,['rest','wave','celebrate','sleep','umbrella','garden'].indexOf(pose));
  return {backgroundImage:'url('+(atlases[sign]||aries)+')',backgroundPosition:(index%3*50)+'% '+(index>=3?'100%':'0%')};
}

export function poseFor(model,ready) {
  if(model.key==='quick')return 'wave';
  if(!ready)return 'rest';
  if(model.pose==='umbrella')return 'umbrella';
  if(model.garden)return 'garden';
  if(['goals','plans','emergency'].includes(model.key)&&model.points?.[0]===100)return 'celebrate';
  if(model.key==='companion')return 'wave';
  return 'rest';
}

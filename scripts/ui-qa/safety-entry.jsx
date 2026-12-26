// Render the real reporting and moderator components, not a reimplementation.
import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {AIReportControl} from '../../src/components/NasrinAIChat';
import NasrinAIMessage from '../../src/components/NasrinAIMessage';
import {AIModerationQueue,ReviewQueue} from '../../src/owner/OwnerConsole';
import {setLanguage,loadLanguage} from '../../src/lib/i18n';
import '../../src/App.css';
import '../../src/Elevation.css';
const params=new URLSearchParams(location.search);
const owner='11111111-1111-4111-8111-111111111111';
const messageId='22222222-2222-4222-8222-222222222222';
const reportId='33333333-3333-4333-8333-333333333333';
const session={user:{id:owner},access_token:'synthetic:'+owner};
const mode=params.get('mode')==='dark'?'dark':'light';
const locale=params.get('locale')||'en';
document.documentElement.dataset.theme=mode;
document.documentElement.classList.toggle('dark',mode==='dark');
if(params.has('large'))document.documentElement.style.fontSize='200%';
function ModeratorFixture(){
  const [reports,setReports]=useState([{id:reportId,reason:'privacy',status:'pending',created_at:'2026-11-28T00:00:00Z'}]);
  const refresh=()=>setReports([]);
  return <div className="occ-root"><main className="occ-content"><AIModerationQueue session={session} reports={reports} nextCursor={reports.length?reportId:null} refresh={refresh}/></main></div>;
}
// The friend desk with every kind of report, one of them open for review.
function FriendDeskFixture(){
  const kinds=[['message','pending'],['message','escalated'],['summary','pending'],['request','pending']];
  const [reports]=useState(()=>kinds.map(([reason,status],i)=>({id:reportId+i,reason,status,reported:messageId,created_at:'2026-12-2'+i+'T00:00:00Z'})));
  const request=async(_view,_params,body)=>({...reports.find(r=>r.id===body.reportId),messageKind:'text',message:'Fictional reported message. '.repeat(6)});
  return <div className="occ-root"><main className="occ-content"><ReviewQueue kind="friend" session={session} request={request} reports={reports} refresh={()=>{}}/></main></div>;
}
async function render(){
  setLanguage(locale);
  await loadLanguage(locale);
  createRoot(document.getElementById('root')).render(params.get('view')==='owner'?<ModeratorFixture/>:params.get('view')==='friends'?<FriendDeskFixture/>:
    <div className={'movo-app theme-'+mode+' accent-green'} style={{minHeight:'100dvh',background:'var(--bg)',color:'var(--text)',padding:16,boxSizing:'border-box'}}>
      <main style={{maxWidth:640,margin:'0 auto',minWidth:0}}>
        <article className="movo-ai-message assistant">
          <span className="movo-ai-message-label">NasrinAI</span>
          <NasrinAIMessage content="Fictional budgeting example: check your records before making a decision."/>
          <AIReportControl session={session} messageId={messageId}/>
        </article>
      </main>
    </div>);
}
render().catch(error=>{document.body.textContent='Fixture failed';throw error;});

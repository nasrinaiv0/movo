import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import VoiceRoom from './VoiceRoom';
import { hasQuestionReader, readQuestion } from '../../lib/questionReader';
import { useFrame } from '../finance/frame';
jest.mock('../Companion',()=>()=>null);
jest.mock('../../lib/questionReader',()=>({hasQuestionReader:jest.fn(),readQuestion:jest.fn()}));
jest.mock('../finance/frame',()=>({...jest.requireActual('../finance/frame'),useFrame:jest.fn()}));
global.IS_REACT_ACT_ENVIRONMENT=true;

const frame=spent=>({today:'2026-03-12',code:'PHP',cash:0,worth:0,debt:0,reserved:0,money:n=>'PHP '+(n/100).toFixed(2),
  current:{income:0,spending:spent},goals:[],plans:[],budgets:[],obligations:[],
  rows:[{type:'expense',day:'2026-03-11',amount:spent,category:'Food'}]});
const c={lang:{locale:'es-ES-u-nu-latn'},profileCurrent:()=>true};
let host,root,reader;
const render=()=>act(()=>root.render(<VoiceRoom c={c} initial={{kind:'open'}} onClose={()=>{}} onReview={()=>{}}/>));
const ask=async text=>{
  const field=host.ownerDocument.querySelector('input[type="text"],textarea,.voice-room input,input');
  act(()=>{
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field),'value').set.call(field,text);
    field.dispatchEvent(new Event('input',{bubbles:true}));
  });
  act(()=>field.closest('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
  await act(async()=>{jest.advanceTimersByTime(100);});
};
beforeEach(()=>{
  jest.useFakeTimers();
  host=document.createElement('div');document.body.appendChild(host);root=createRoot(host);
  useFrame.mockReturnValue({data:frame(700)});
  hasQuestionReader.mockReset().mockReturnValue(true);
  readQuestion.mockReset().mockImplementation(()=>{
    reader={cancel:jest.fn()};
    reader.answer=new Promise(resolve=>{reader.resolve=resolve;});
    return reader;
  });
  render();
});
afterEach(()=>{act(()=>root.unmount());host.remove();jest.useRealTimers();});

test('a question MOVO knows never reaches the model',async()=>{
  await ask('How much did I spend this month?');
  expect(readQuestion).not.toHaveBeenCalled();
  expect(document.body.textContent).toContain('PHP 7.00');
});
test('the model sorts other questions, and the figures are those of the moment of the answer',async()=>{
  await ask('Did I go overboard on meals lately?');
  expect(readQuestion).toHaveBeenCalledWith('Did I go overboard on meals lately?','es-ES');
  useFrame.mockReturnValue({data:frame(900)});
  render();
  await act(async()=>reader.resolve({topic:'spending',period:'thisMonth',category:'food'}));
  expect(document.body.textContent).toContain('PHP 9.00');
  expect(document.body.textContent).not.toContain('PHP 7.00');
});
test('a late answer is dropped once its records are gone',async()=>{
  await ask('Did I go overboard on meals lately?');
  useFrame.mockReturnValue({reason:'hidden'});
  render();
  expect(reader.cancel).toHaveBeenCalled();
  await act(async()=>reader.resolve({topic:'spending',period:'thisMonth',category:null}));
  expect(document.querySelector('.voice-answer')).toBeNull();
});
test.each([[true,null],[false,undefined]])('keeps the usual hint when nothing was understood (iPhone: %s)',async(iphone,choice)=>{
  hasQuestionReader.mockReturnValue(iphone);
  await ask('Tell me something nice');
  if(iphone) await act(async()=>reader.resolve(choice));
  else expect(readQuestion).not.toHaveBeenCalled();
  expect(document.body.textContent).toContain('Try a topic below or describe one transaction.');
});

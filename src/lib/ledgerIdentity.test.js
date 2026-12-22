import { addLedgerRows, verifiedLedgerRows } from './ledgerIdentity';
import { accountBalance } from './financeCalculations';
const bank={id:'bank',currency:'PHP',opening_balance:429.35};
const row={id:'incoming',account_id:bank.id,transaction_type:'income',amount:80,currency:'PHP'};
test('the same shortcut can be projected before the save callback runs without double credit',()=>{
  const current=[row];
  expect(addLedgerRows(current,[{...row}])).toBe(current);
  expect(accountBalance(bank,verifiedLedgerRows([row,{...row}]))).toBe(509.35);
});
test('separate transactions of the same amount remain separate',()=>{
  const items=addLedgerRows([row],[{...row,id:'other'}]);
  expect(items).toHaveLength(2);
  expect(accountBalance(bank,items)).toBe(589.35);
  expect(verifiedLedgerRows(items)).toBe(items);
});
test('mixed imports preserve order and cannot append one wallet twice',()=>{
  const next={...bank,id:'cash'};
  expect(addLedgerRows([bank],[bank,next,next],true)).toEqual([bank,next]);
});
test('a conflicting copy cannot be silently selected on restart',()=>{
  expect(()=>verifiedLedgerRows([row,{...row,amount:79}])).toThrow('financial_workspace_divergent_rows');
});

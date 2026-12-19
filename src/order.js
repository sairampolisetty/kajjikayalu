const find=s=>document.querySelector(s);
const money=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0});
const price=10;

export function initOrder(){
  const basket=find('#basket'), form=find('#request');
  const quantity=find('#qty'),area=find('#area'),status=find('#copied'),manual=find('#manual');
  const chips=[...form.querySelectorAll('[data-count]')];
  const count=()=>quantity.valueAsNumber;
  function refresh(){
    status.textContent='';
    manual.hidden=true;
    const n=count();
    quantity.setCustomValidity(Number.isFinite(n)&&(!Number.isSafeInteger(n)||!Number.isSafeInteger(n*price))?'Enter a whole number of pieces.':'');
    area.setCustomValidity(area.value&&!area.value.trim()?'Enter a town or PIN code.':'');
    const valid=quantity.validity.valid;
    find('#subtotal').textContent=valid?money.format(n*price):'N/A';
    find('#less').disabled=!valid||n<=1;
    chips.forEach(chip=>chip.setAttribute('aria-pressed',Number(chip.dataset.count)===n));
    find('#message').value=valid?[
      'Hello! I’d like to order Kajjikayalu from Valaparla.',
      'Quantity: '+n+(n===1?' piece':' pieces')+' × ₹10',
      'Subtotal: '+money.format(n*price)+' (before shipping or delivery)',
      'Delivery location: '+area.value.trim(),
      'Please confirm availability, shipping or delivery charges, the total and how to pay.'
    ].join('\n'):'';
  }
  function setCount(n){quantity.value=n;refresh()}
  form.addEventListener('input',refresh);
  find('#less').onclick=()=>setCount(Math.max(1,count()-1));
  find('#more').onclick=()=>setCount(quantity.validity.valid?count()+1:1);
  chips.forEach(chip=>chip.onclick=()=>setCount(Number(chip.dataset.count)));
  form.addEventListener('submit',event=>{
    refresh();
    if(!form.reportValidity())event.preventDefault();
  });
  find('.copy').onclick=async()=>{
    refresh();
    if(!form.reportValidity())return;
    const request=find('#message').value;
    try{await navigator.clipboard.writeText(request);status.textContent='Request copied. Send it to +91 62815 11578.'}
    catch{manual.hidden=false;manual.value=request;manual.focus();manual.select();status.textContent='Copy the selected message.'}
  };
  document.querySelectorAll('[data-order]').forEach(button=>button.onclick=()=>{
    find('#chapters').close();
    refresh();
    basket.showModal();
  });
  find('#basket .close').onclick=()=>basket.close();
  basket.addEventListener('click',e=>{
    if(e.target===basket&&e.clientX<basket.getBoundingClientRect().left)basket.close();
  });
  find('.share-story').onclick=async()=>{
    const url=find('[rel="canonical"]').href;
    const msg=find('.shared');
    try{
      if(navigator.share)await navigator.share({title:document.title,text:'Half for you, half for me. A little taste of Valaparla.',url});
      else {await navigator.clipboard.writeText(url);msg.textContent='Story link copied.'}
    }catch(e){if(e.name!=='AbortError')msg.textContent=url}
  };
  refresh();
}

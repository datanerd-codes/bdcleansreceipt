export type Receipt = { id:string; receipt_number:string; customer_name:string; customer_phone:string|null; customer_email:string|null; customer_address:string|null; service_type:string; service_description:string; service_location:string|null; service_date:string|null; total_amount:number; amount_paid:number; outstanding_balance:number; payment_method:string; payment_date:string|null; payment_status:string; additional_notes:string|null; public_token:string; is_public:boolean; created_at:string }
export type Settings = { business_name:string; logo_url:string|null; phone:string|null; email:string|null; address:string|null; website:string|null; footer_message:string; currency:string }
export const blankSettings:Settings={business_name:'Baiden Cleans',logo_url:null,phone:'+233 25 603 7333',email:'contact@baidencleans.com',address:'Father Odai Kwabina Street, Accra, Ghana',website:'www.baidencleans.com',footer_message:'Thank you for choosing Baiden Cleans. We appreciate your trust in our services.',currency:'GHS'}
export const money=(n:number)=>new Intl.NumberFormat('en-GH',{style:'currency',currency:'GHS'}).format(n)
export const statusFor=(total:number,paid:number)=>paid===0?'Unpaid':paid>=total?'Paid':'Partially Paid'
export async function makePdf(r:Receipt,s:Settings){
 const {jsPDF}=await import('jspdf')
 const d=new jsPDF({format:'a4',unit:'mm'}), left=19, right=191, width=172
 d.setFillColor(45,55,72); d.rect(0,0,210,55,'F')
 try{const logo=await (await fetch('/brand/baiden-cleans-full-white.svg')).text();const darkBg=logo.replace(/(<svg[^>]*>)/,'$1<rect x="0" y="0" width="135.81" height="54.66" fill="#2D3748"/>');await d.addSvgAsImage(darkBg,left,9,48,20,undefined,true)}catch{d.setTextColor(255,255,255);d.setFont('helvetica','bold');d.setFontSize(15);d.text(s.business_name,left,19)}
 d.setTextColor(255,255,255); d.setFont('helvetica','normal'); d.setFontSize(9); d.text('Professional Cleaning Services',left,35)
 const contacts=[s.phone,s.email,s.address,s.website].filter((v):v is string=>Boolean(v)).join('  •  ')
 if(contacts) d.text(contacts,75,20,{maxWidth:116})
 try{const icon=await (await fetch('/brand/baiden-cleans-icon.svg')).text();const faint=icon.replace(/<svg([^>]*)>/,'<svg$1 opacity="0.055">');await d.addSvgAsImage(faint,78,105,54,69,undefined,true)}catch{/* PDF content remains legible if vector watermark rendering is unavailable. */}
 d.setFont('helvetica','bold'); d.setFontSize(24); d.text('RECEIPT',left,72)
 d.setFontSize(10); d.setTextColor(38,50,47); d.text(r.receipt_number,191,68,{align:'right'});d.setFont('helvetica','normal');d.text(`Issued ${new Date(r.created_at).toLocaleDateString('en-GB')}`,191,75,{align:'right'})
 const line=(y:number)=>{d.setDrawColor(225,230,228);d.line(left,y,191,y)}
 d.setFont('helvetica','bold');d.setFontSize(9);d.setTextColor(111,122,118);d.text('BILLED TO',left,91);d.text('SERVICE DETAILS',108,91)
 d.setFont('helvetica','bold');d.setFontSize(12);d.setTextColor(38,50,47);d.text(r.customer_name,left,100)
 d.setFont('helvetica','normal');d.setFontSize(9);d.setTextColor(80,90,86)
 const customer=[r.customer_phone,r.customer_email,r.customer_address].filter((v):v is string=>Boolean(v));if(customer.length)d.text(customer,left,107,{maxWidth:75})
 d.setFont('helvetica','bold');d.setTextColor(38,50,47);d.text(r.service_type,108,100)
 d.setFont('helvetica','normal');d.setTextColor(80,90,86)
 let serviceY=107; const desc=d.splitTextToSize(r.service_description,width-90);for(const lineText of desc){if(serviceY>263){d.addPage();serviceY=22}d.text(lineText,108,serviceY);serviceY+=4.5}
 if(r.service_location){if(serviceY>263){d.addPage();serviceY=22}d.text(`Location: ${r.service_location}`,108,serviceY);serviceY+=5} if(r.service_date){if(serviceY>263){d.addPage();serviceY=22}d.text(`Service date: ${new Date(r.service_date+'T00:00:00').toLocaleDateString('en-GB')}`,108,serviceY)}
 let detailY=Math.max(143,serviceY+14);if(detailY>220){d.addPage();detailY=25}line(detailY)
 d.setFont('helvetica','bold');d.setFontSize(9);d.setTextColor(111,122,118);d.text('PAYMENT SUMMARY',left,detailY+11)
 const rows:[string,string][]=[['Total service amount',money(r.total_amount)],['Amount paid',money(r.amount_paid)],['Outstanding balance',money(r.outstanding_balance)],['Payment method',r.payment_method],['Payment status',r.payment_status]]
 let y=detailY+23
 rows.forEach(([label,value],i)=>{d.setFont('helvetica',i===2?'bold':'normal');d.setFontSize(i===2?11:10);d.setTextColor(i===2?24:65,i===2?82:76,i===2?73:70);d.text(label,left,y);d.text(value,191,y,{align:'right'}); y+=9;if(i===1)line(y-4)})
 if(r.additional_notes){y+=4;d.setFont('helvetica','bold');d.setFontSize(9);d.text('NOTES',left,y);y+=6;d.setFont('helvetica','normal');d.setFontSize(9);const noteLines=d.splitTextToSize(r.additional_notes,width);for(const lineText of noteLines){if(y>264){d.addPage();y=22}d.text(lineText,left,y);y+=4.5}}
 y=y>250?25:Math.max(y+18,250);line(y-6);d.setFont('helvetica','normal');d.setFontSize(10);d.setTextColor(65,76,70);d.text(d.splitTextToSize(s.footer_message,width),left,y);d.setDrawColor(115,128,120);d.line(132,275,190,275);d.setFontSize(8);d.text('Authorised signature',161,281,{align:'center'})
 d.save(`Baiden-Cleans-${r.receipt_number}.pdf`)
}
export function whatsapp(r:Receipt){const link=`${location.origin}/public/${r.public_token}`, msg=`Hello ${r.customer_name},\n\nThank you for choosing Baiden Cleans.\n\nYour receipt ${r.receipt_number} is ready.\n\nYou can view your receipt here: ${link}\n\nWe appreciate your business.`;return `https://wa.me/${(r.customer_phone||'').replace(/\D/g,'')}?text=${encodeURIComponent(msg)}`}

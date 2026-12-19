import ExcelJS from 'exceljs'
import PDFDocument from 'pdfkit'
import {createRequire} from 'node:module'
import {dateKey,day,categories,buildings,states} from './store.mjs'

const font=createRequire(import.meta.url).resolve('dejavu-fonts-ttf/ttf/DejaVuSans.ttf')
const mean=values=>values.length?Number((values.reduce((a,b)=>a+b,0)/values.length).toFixed(2)):null
function group(rows,key){
  const counts=new Map()
  for(const row of rows)counts.set(key(row),(counts.get(key(row))||0)+1)
  return [...counts].sort((a,b)=>b[1]-a[1])
}
export function isDate(value){
  return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
    Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value
}
export function report(db,from,to){
  const start=Date.parse(from+'T00:00:00+03:00')
  const end=Date.parse(to+'T00:00:00+03:00')+day
  if(!isDate(from)||!isDate(to)||!(end>start)||end-start>366*day)return null
  const rows=db.all(`SELECT t.*,u.name FROM tickets t LEFT JOIN users u ON u.id=t.worker
    WHERE t.created>=? OR t.closed>=? OR t.state<2 ORDER BY t.created DESC`,2*start-end,2*start-end)
  const feedback=db.all(`SELECT r.*,u.name,t.title FROM reviews r JOIN tickets t ON r.ticket=t.id
    JOIN users u ON r.worker=u.id WHERE at>=? AND at<? ORDER BY at DESC`,2*start-end,end)
  const between=(a,b)=>ms=>ms!=null&&ms>=a&&ms<b
  const today=dateKey(Date.now())
  function totals(inPeriod){
    const solved=rows.filter(t=>t.state===2&&inPeriod(t.closed))
    const rated=feedback.filter(r=>inPeriod(r.at))
    const timed=solved.filter(t=>t.deadline)
    return {
      created:rows.filter(t=>inPeriod(t.created)).length,
      solved:solved.length,
      rejected:rows.filter(t=>t.state===3&&inPeriod(t.closed)).length,
      hours:mean(solved.map(t=>(t.closed-t.created)/3600000)),
      onTime:mean(timed.map(t=>dateKey(t.closed)<=t.deadline?100:0)),
      rating:mean(rated.map(r=>r.score))
    }
  }
  const inPeriod=between(start,end)
  const created=rows.filter(t=>inPeriod(t.created))
  const reviews=feedback.filter(r=>inPeriod(r.at))
  const active=rows.filter(t=>t.state<2)
  const staff=db.all('SELECT id,name FROM users WHERE role=3 AND enabled=1').map(u=>({
    name:u.name,load:active.filter(t=>t.worker===u.id).length,
    solved:rows.filter(t=>t.worker===u.id&&t.state===2&&inPeriod(t.closed)).length,
    rating:mean(reviews.filter(r=>r.worker===u.id).map(r=>r.score))
  }))
  return {
    from,to,period:totals(inPeriod),previous:totals(between(2*start-end,start)),
    overdue:active.filter(t=>t.deadline&&t.deadline<today).length,
    categories:group(created,t=>categories[t.cat]),
    places:group(created,t=>[buildings[t.building],t.floor?`${t.floor} эт.`:'',t.place].filter(Boolean).join(' · ')),
    staff,reviews,
    tickets:rows.filter(t=>inPeriod(t.created)||inPeriod(t.closed)).map(t=>[
      t.id,t.title,buildings[t.building],t.floor,t.place,categories[t.cat],states[t.state],
      t.name||'',dateKey(t.created),t.deadline||'',t.closed?dateKey(t.closed):''
    ])
  }
}

function tables(data){
  const labels={created:'Поступило',solved:'Решено',rejected:'Отклонено',hours:'Среднее время, ч',onTime:'В срок, %',rating:'Оценка из 5'}
  return {
    'Сводка':[['Показатель',`${data.from} / ${data.to}`,'Предыдущий период'],
      ...Object.entries(labels).map(([key,name])=>[name,data.period[key],data.previous[key]]),
      ['Просрочено сейчас',data.overdue]],
    'Исполнители':[['Имя','В работе и назначено сейчас','Решено','Оценка'],...data.staff.map(s=>[s.name,s.load,s.solved,s.rating])],
    'Категории':[['Категория','Заявок'],...data.categories],
    'Места':[['Место','Заявок'],...data.places],
    'Отзывы':[['Заявка','Дата','Мастер','Оценка','Комментарий','Результат'],...data.reviews.map(r=>[r.ticket,dateKey(r.at),r.name,r.score,r.comment,r.problem?'Осталась проблема':'Подтверждено'])],
    'Заявки':[['Номер','Описание','Корпус','Этаж','Место','Категория','Статус','Исполнитель','Создана','Срок','Закрыта'],...data.tickets]
  }
}
export async function download(res,data,type){
  res.attachment(`LI7-${data.from}-${data.to}.${type}`)
  if(type==='xlsx'){
    const book=new ExcelJS.Workbook()
    for(const [title,rows] of Object.entries(tables(data))){
      const sheet=book.addWorksheet(title,{views:[{state:'frozen',ySplit:1}]})
      sheet.addRows(rows)
      sheet.columns.forEach(col=>{
        let width=12
        col.eachCell(cell=>{width=Math.max(width,cell.text.length+4)})
        col.width=Math.min(width,55)
        col.alignment={wrapText:true,vertical:'middle'}
      })
      const header=sheet.getRow(1)
      header.height=24
      header.font={bold:true,color:{argb:'FFFFFFFF'}}
      header.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF0078F4'}}
    }
    await book.xlsx.write(res)
    res.end()
    return
  }
  const pdf=new PDFDocument({size:'A4',margin:38})
  pdf.pipe(res)
  pdf.font(font).fontSize(18).text(`ЛИ7 / ${data.from} - ${data.to}`)
  for(const [title,rows] of Object.entries(tables(data))){
    if(pdf.y>700)pdf.addPage()
    pdf.moveDown().fillColor('#0063ce').fontSize(14).text(title)
    pdf.fillColor('#172034').fontSize(10)
    for(const row of rows)pdf.text(row.map(x=>x??'нет данных').join('   /   '),{paragraphGap:5})
  }
  pdf.end()
}

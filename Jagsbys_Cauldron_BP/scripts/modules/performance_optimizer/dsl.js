// DOMAIN SPECIFIC LANGUAGE — Burst for BPO
const typs={
	__proto__:null,
	obj:1,
	arr:0
},regex=/^\d+$/;
/**
 * @param {string} str
 * @param {0} [typ]
 * @returns {string[]}
*/
/**
 * @param {string} str
 * @param {1} [typ]
 * @returns {Record<string, any>}
*/
export function parse(str,typ){
	if(!str)return typ===typs.obj?{}:[];
	if(typ==undefined){
		//@ts-expect-error
		if(str.includes('\x01'))typ=typs.obj;
		//@ts-expect-error
		else typ=typs.arr;
		return parse(str,typ);
	}
	if(typ===typs.arr){
		const arr=[];
		let i=0,j=str.indexOf('\x02');
		while(j!==-1){
			const s=str.substring(i,j).trim();
			if(s.length)arr[arr.length]=s;
			i=j+1;j=str.indexOf('\x02',i);
		}
		const s=str.substring(i).trim();
		if(s.length)arr[arr.length]=s;
		return arr;
	}
	const data={},spl=str.split('\x02'),
	_true='\x05',_false='\x06';
	for(const line of spl){
		const st=line.indexOf('\x01');
		/**@type{any}*/
		let k=line.substring(0,st),
		/**@type{any}*/
		v=line.substring(st+1);
		if(!k||!v)continue;
		if(v===_true)v=true;
		else if(v===_false)v=false;
		else if(regex.test(v))v=+v;
		data[k]=v;
	}
	return data;
}
/**
 * @param {any[]|object} data
*/
export function string(data){
	if(Array.isArray(data))return data.join('\x02');
	else if(!data||typeof data!=='object')return;
	const str=[],cl=Object.prototype.hasOwnProperty;
	for(const k in data){
		if(!cl.call(data,k))continue;
		let	v=data[k];
		if(v===true)v='\x05'
		else if(v===false)v='\x06';
		str.push(k+'\x01'+v);
	}
	return str.join('\x02');
}

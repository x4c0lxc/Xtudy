export function createAccountProfiles(db,{now=Date.now}={}){
 db.exec('CREATE TABLE IF NOT EXISTS account_profiles(user_id TEXT PRIMARY KEY,nickname TEXT NOT NULL DEFAULT "",avatar TEXT NOT NULL DEFAULT "",month TEXT NOT NULL DEFAULT "",avatar_changes INTEGER NOT NULL DEFAULT 0,nickname_changes INTEGER NOT NULL DEFAULT 0)');
 const month=()=>new Date(now()+8*3600000).toISOString().slice(0,7);
 function get(id){const r=db.prepare('SELECT * FROM account_profiles WHERE user_id=?').get(id);return{nickname:r?.nickname||'Xtudy 用户',avatar:r?.avatar||'',avatarRemaining:1-(r?.month===month()?r.avatar_changes:0),nicknameRemaining:5-(r?.month===month()?r.nickname_changes:0)}}
 function save(id,input){db.exec('BEGIN IMMEDIATE');try{db.prepare('INSERT OR IGNORE INTO account_profiles(user_id) VALUES(?)').run(id);db.prepare('UPDATE account_profiles SET month=?,avatar_changes=0,nickname_changes=0 WHERE user_id=? AND month<>?').run(month(),id,month());const r=db.prepare('SELECT * FROM account_profiles WHERE user_id=?').get(id);let nickname=r.nickname,avatar=r.avatar,n=r.nickname_changes,a=r.avatar_changes;
 if(input.nickname!==undefined&&input.nickname!==nickname){nickname=String(input.nickname).trim();if(!nickname||[...nickname].length>30||/[\x00-\x1f\x7f]/.test(nickname))throw Error('昵称需要为1–30个字符。');if(n>=5)throw Error('本月昵称修改次数已用完。');n++}
 if(input.avatar!==undefined&&input.avatar!==avatar){avatar=String(input.avatar);if(!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(avatar)||avatar.length>500000)throw Error('头像格式无效或超过大小限制。');const bytes=Buffer.from(avatar.split(',')[1],'base64');if(bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('请上传有效的 PNG 头像。');if(a>=1)throw Error('本月头像已修改，下月可再次更改。');a++}
 db.prepare('UPDATE account_profiles SET nickname=?,avatar=?,avatar_changes=?,nickname_changes=? WHERE user_id=?').run(nickname,avatar,a,n,id);db.exec('COMMIT');return get(id)}catch(e){db.exec('ROLLBACK');throw e}}
 return{get,save};
}

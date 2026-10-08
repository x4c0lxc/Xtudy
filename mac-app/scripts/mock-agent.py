from http.server import BaseHTTPRequestHandler,HTTPServer
import json,re
class Handler(BaseHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_POST(self):
  body=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
  if 'messages' in body:parts=body['messages'][1]['content']
  elif isinstance(body.get('input'),list) and body['input'] and 'content' in body['input'][0]:parts=body['input'][0]['content']
  else:parts=body['input']
  text='\n'.join(str(p.get('text','')) for p in parts)
  if '只做原文范围规划' in text:
   ids=re.findall(r'^\[(p\d+-r\d+)\]',text,re.M)
   result={'blocks':[{'start':ids[0],'end':ids[-1],'label':'正文关系完整板块','reason':'定义及连续解释构成同一论证'}]}
  else:
   pages=list(dict.fromkeys(map(int,re.findall(r'文件第 (\d+) 页',text))))
   result={'title':'原文测试','subtitle':'回到正文','terms':[],'sections':[{'name':'正文','items':[{'title':'正文分析','en':'Original source','summary':'阅读完整定义与解释。','explanation':'**前提**来自原文。\n\n$$a_n \\to a$$','quote':'这不是原文引句','difficulty':'核对实际条件。','pages':pages}]}]}
  if self.path=='/chat':output={'choices':[{'message':{'content':json.dumps(result,ensure_ascii=False)}}]}
  elif self.path=='/responses':output={'output':[{'content':[{'type':'output_text','text':json.dumps(result,ensure_ascii=False)}]}]}
  else:output=result
  data=json.dumps(output,ensure_ascii=False).encode();self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
HTTPServer(('127.0.0.1',19876),Handler).serve_forever()

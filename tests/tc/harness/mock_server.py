# Serveur factice (sans MongoDB) : sert public/ + une API /api/tc minimale en mémoire, pour tester le mini-éditeur dans un vrai navigateur.
import json, zlib, struct, sys, re, os
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', 'public'))
HERE = os.path.dirname(os.path.abspath(__file__))
FONT = os.path.join(HERE, '..', 'fixtures', 'DejaVuSans.ttf')
def png(w, h, rgb=(250, 248, 235)):
    raw = b''.join(b'\x00' + bytes(rgb) * w for _ in range(h))
    ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw)) + ch(b'IEND', b'')
SYS = [('الاسم_واللقب','الاسم واللقب','text','person','ar'),('مستوى_النشاط','المستوى','text','promotion','level'),('رقم_التجمع','رقم التجمع','number','promotion','session'),('تاريخ_بداية_النشاط','تاريخ بداية النشاط','date','promotion','start'),('تاريخ_نهاية_النشاط','تاريخ نهاية النشاط','date','promotion','end')]
VARS = [{'id':'v%d'%i,'key':k,'label':l,'dtype':d,'src':{'type':t,'field':f},'desc':'','fmt':{'date':'DD/MM/YYYY','lang':'ar','digits':'latin','pad':0,'prefix':'','suffix':'','case':'none','fallback':''},'system':True} for i,(k,l,d,t,f) in enumerate(SYS)]
DB = {'designs': {}, 'fonts': [], 'saves': [],
 'persons': [{'id':'p1','ar':'أحمد بن علي','en':'Ahmed Ben Ali'},{'id':'p2','ar':'سمير قدور','en':'Samir Kaddour'}],
 'promos': [{'id':'pr1','name':'دفعة 1','level':'FAF 1','session':'الثاني','start':'2026-01-05','end':'2026-01-10','place':'الوادي','personIds':['p2'],'count':1},
            {'id':'pr2','name':'دفعة 2','level':'FAF 2','session':None,'start':'2026-03-01','end':'2026-03-05','place':'','personIds':['p1'],'count':1}]}
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, code, body, ct='application/json'):
        if not isinstance(body, bytes): body = json.dumps(body).encode()
        self.send_response(code); self.send_header('Content-Type', ct); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
    def api(self, m, path, body):
        p = path.split('?')[0]
        if p == '/d/categories': return {'items':[{'id':'c1','scope':'model','name':'شهادة المشاركة'}]}
        if p == '/d/backgrounds': return {'items':[{'id':'bg1','name':'نموذج','w':1123,'h':794,'blob':'bgblob','thumb':'','cat':'c1','kind':'participation','archived':False}]}
        if p == '/d/library': return {'items':[]}
        if p == '/d/variables': return {'items':VARS}
        if p == '/d/fonts': return {'items':DB['fonts'],'categories':[]}
        if p == '/persons': return {'items':DB['persons']}
        if p == '/promotions': return {'items':DB['promos']}
        if p == '/officials': return {'items':[]}
        if p == '/d/designs' and m == 'POST':
            d = {'id':'d1','name':body['name'],'cat':body.get('cat',''),'kind':body.get('kind','participation'),'bg':body['bg'],'rev':1,'doc':{'w':1123,'h':794,**body['doc']}}
            DB['designs']['d1'] = d; DB['saves'].append(body); return {'item':d}
        m2 = re.match(r'^/d/designs/(\w+)$', p)
        if m2 and m == 'GET': return {'item':DB['designs'][m2.group(1)]}
        if m2 and m == 'PUT':
            d = DB['designs'][m2.group(1)]; d['doc'] = {'w':1123,'h':794,**body['doc']}; d['rev'] += 1; DB['saves'].append(body); return {'item':d}
        if p == '/stats' or p == '/summary': return {'recent':[],'counts':{},'items':[]}
        if p == '/__addfont': DB['fonts'].append({'id':'f1','family':'Sultan Bold','displayName':'Sultan Bold','weight':700,'style':'normal','ext':'ttf','blob':'fontblob','size':700000,'category':'decorative','ar':True,'latin':True,'hash':'abc','createdAt':'2026-01-01','designs':0,'issued':0}); return {'ok':1}
        if p == '/__saves': return {'saves':DB['saves']}
        return {'items':[]}
    def handle_any(self, m):
        n = int(self.headers.get('Content-Length') or 0); raw = self.rfile.read(n) if n else b''
        body = json.loads(raw) if raw else None
        u = self.path
        if u.startswith('/api/tc/d/blob/bgblob'): return self.send(200, png(1123, 794), 'image/png')
        if u.startswith('/api/tc/d/blob/fontblob'): return self.send(200, open(FONT,'rb').read(), 'font/ttf')
        if u.startswith('/api/tc/'): return self.send(200, self.api(m, u[len('/api/tc'):], body))
        if u == '/__harness': return self.send(200, open(os.path.join(HERE,'index.html'),'rb').read(), 'text/html; charset=utf-8')
        f = os.path.join(ROOT, u.lstrip('/').split('?')[0])
        if os.path.isfile(f):
            ct = 'text/css' if f.endswith('.css') else 'application/javascript' if f.endswith('.js') else 'application/octet-stream'
            return self.send(200, open(f,'rb').read(), ct + '; charset=utf-8' if ct != 'application/octet-stream' else ct)
        self.send(404, {'error':'nf'})
    def do_GET(self): self.handle_any('GET')
    def do_POST(self): self.handle_any('POST')
    def do_PUT(self): self.handle_any('PUT')
    def do_DELETE(self): self.handle_any('DELETE')
if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1]) if len(sys.argv) > 1 else 3222), H).serve_forever()

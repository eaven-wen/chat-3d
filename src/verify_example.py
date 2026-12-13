"""从提交的两个 OBJ 独立计算变化。运行 python verify_example.py。"""
from pathlib import Path
import hashlib
import json
import math

root = Path(__file__).resolve().parent / '复算样例'
meta = json.loads((root / '测量.json').read_text(encoding='utf-8'))
v1 = json.loads((root / 'V1.json').read_text(encoding='utf-8'))
if not __debug__:
    raise RuntimeError('请用 python verify_example.py 运行，以免跳过复算断言。')
assert (v1['version'],meta['version'])==(1,2)
assert v1['selection']==meta['selection']
assert v1['settings']==meta['editMeasurement']['originSettings']
session=v1['processing']['conversationId']
for item in (v1, meta):
    for step in (item['processing'],item['acceptedBy']):
        assert session and step['conversationId']==session
        assert step['meshReview']['sourceMessage']==step['messageId']
        assert step['meshReview']['candidates']==[item['candidateId']]
    assert item['processing']['previousTurn']['candidateId']==item['processing']['basedOnCandidate']
print('V1、V2 来自同一会话，选区及本轮起点一致，两个版本的候选和采用记录均匹配。')

def read_obj(path):
    vertices, faces = [], []
    for line in path.read_text(encoding='utf-8-sig').splitlines():
        if line.startswith('v '):
            vertices.append(tuple(map(float, line.split()[1:4])))
        elif line.startswith('f '):
            faces.append(line.split()[1:])
    return vertices, faces

before, faces1 = read_obj(root / 'V1.obj')
result = root / meta['objFile']
after, faces2 = read_obj(result)
assert len(before) == len(after) and faces1 == faces2 and faces1
assert all(math.isfinite(c) for mesh in (before,after) for xyz in mesh for c in xyz)
sel = meta['selection']
ids = sel['evaluated']
affected = set(sel['affected'])
axis = 'XYZ'.index(sel['widthAxis'][-1])
vertical = 'XYZ'.index(sel['heightAxis'][-1])
def width(vertices):
    values = [vertices[i][axis] for i in ids]
    return max(values) - min(values)

w1, w2 = width(before), width(after)
reduction = 100 * (1-w2/w1)
dist = [math.dist(a,b) for a,b in zip(before,after)]
outside = max(d for i,d in enumerate(dist) if i not in affected)
height = max(abs(a[vertical]-b[vertical]) for a,b in zip(before,after))
protected = [max(dist[i] for i in part['ids']) for part in sel['protected']]
recovered = result.read_bytes() == (root/'越界后V2.obj').read_bytes()
assert hashlib.sha256(result.read_bytes()).hexdigest() == meta['sha256']
print(f'V1 {w1:.6f} -> V2 {w2:.6f}   收窄 {reduction:.6f}%')
print(f'移动的顶点 {sum(d > 1e-6 for d in dist)}   高度方向最大位移 {height:g}   选区外最大位移 {outside:g}')
print('各保护区最大位移', protected, '越界后找回的 V2 逐字节相同', recovered)
assert abs(reduction-2.5) <= .01 and max(height,outside,*protected) <= 1e-6 and recovered
assert sum(d>1e-6 for d in dist)==464
for width_key,actual in [('widthBefore',w1),('widthAfter',w2),('reductionPercent',reduction)]:
    assert math.isclose(meta['editMeasurement'][width_key],actual,abs_tol=1e-6)
cup = root / '杯口'
left, faces1 = read_obj(cup/'cupV1.obj')
right, faces2 = read_obj(cup/'cupV2.obj')
assert faces1 and faces1==faces2 and len(left)==len(right)==1166
def rim_width(points):
    xs=[x for x,y,z in points if abs(y-80)<1e-6]
    return max(xs)-min(xs)
assert all(abs(a[1]-b[1])<=1e-6 for a,b in zip(left,right))
assert all(math.dist(a,b)<=1e-6 for i,(a,b) in enumerate(zip(left,right)) if i>=818 or a[1]<=60)
assert abs(rim_width(left)-86.4)<1e-6 and abs(rim_width(right)-84.24)<1e-6
for sample,reference in [('restored','cupV1'),('whilePending','cupV1'),('cupRecovered','cupV2')]:
    assert (cup/(sample+'.obj')).read_bytes()==(cup/(reference+'.obj')).read_bytes()
print('杯口 %.2f → %.2f。预览时导出、超限后导出、找回 V1 三次比对均通过。'%(rim_width(left),rim_width(right)))

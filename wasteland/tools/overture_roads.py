"""Fetch road centre lines from Overture Maps (open data on AWS) for a lon/lat box.
Reads only the parquet row groups whose bbox statistics overlap the box."""
import sys, json
import pyarrow.fs as fs, pyarrow.parquet as pq
from concurrent.futures import ThreadPoolExecutor

REL = "overturemaps-us-west-2/release/2026-12-16.0/theme=transportation/type=segment/"
KEEP = {"motorway","trunk","primary","secondary","tertiary"}

def _overlap(md, cols, box):
    W,S,E,N = box
    out=[]
    for g in range(md.num_row_groups):
        rg=md.row_group(g); st={}
        for k,i in cols.items():
            s=rg.column(i).statistics
            if s is None or not s.has_min_max: break
            st[k]=(s.min,s.max)
        else:
            if st["xmin"][0] <= E and st["xmax"][1] >= W and st["ymin"][0] <= N and st["ymax"][1] >= S:
                out.append(g)
    return out

def roads(box):
    s3=fs.S3FileSystem(anonymous=True,region="us-west-2")
    files=[f.path for f in s3.get_file_info(fs.FileSelector(REL)) if f.path.endswith(".parquet")]
    def scan(path):
        f=pq.ParquetFile(path,filesystem=s3)
        names=[f.metadata.schema.column(i).path for i in range(f.metadata.num_columns)]
        cols={k:names.index("bbox."+k) for k in ("xmin","xmax","ymin","ymax")}
        groups=_overlap(f.metadata,cols,box)
        if not groups: return []
        t=f.read_row_groups(groups,columns=["geometry","class","subtype","bbox"])
        res=[]
        W,S,E,N=box
        for geom,cl,st,bb in zip(*(t.column(c).to_pylist() for c in ("geometry","class","subtype","bbox"))):
            if st!="road" or cl not in KEEP: continue
            if bb["xmin"]>E or bb["xmax"]<W or bb["ymin"]>N or bb["ymax"]<S: continue
            res.append((cl,geom))
        return res
    out=[]
    with ThreadPoolExecutor(16) as ex:
        for r in ex.map(scan,files): out+=r
    return out

if __name__=="__main__":
    import time;t=time.time()
    r=roads(tuple(map(float,sys.argv[1:5])))
    print(len(r), time.time()-t)

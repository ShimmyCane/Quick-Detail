# Test errors

Run: 2026-12-17T03:15:53.360Z

Result: FAILED, 36 of 37 test files passed.

## snapshots-branches (Recording, scenes and history)

- Status: FAILED — exit code 1
- To run it alone: `node tests/snapshots-branches.js`
- To see only this file through the runner: `node tools/test-all.js --only snapshots-branches`

Key lines:

```
FAIL deleting a middle sibling leaves the last sibling label unchanged (0.2C)  was 0.2C, now 0.2B
```

Last lines of output:

```
ok   a mark makes a new snapshot: three scenes, the 2nd and 3rd marked  0 2000m 5000m
ok   a snapshot records the sheet at its mark  [{"id":"a","kind":"note","text":"A","at":[0,0]},{"id":"b","kind":"note","text":"B","at":[0,0]}]
ok   snapshot 1 (end of scene 1) is A, B
ok   snapshot 2 (end of scene 2) is B, C after A was deleted  [{"id":"b","kind":"note","text":"B","at":[0,0]},{"id":"c","kind":"note","text":"C","at":[0,0]}]
ok   snapshot 3 (end of scene 3) is B, C, D
ok   reading snapshots does not change the recording
ok   restoring snapshot 1 gives exactly A, B  [{"id":"a","kind":"note","text":"A","at":[0,0]},{"id":"b","kind":"note","text":"B","at":[0,0]}]
ok   restoring replaces the sheet, it does not add to it
ok   restoring snapshot 2 after snapshot 1 gives exactly B, C  [{"id":"b","kind":"note","text":"B","at":[0,0]},{"id":"c","kind":"note","text":"C","at":[0,0]}]
ok   restoring the last snapshot gives B, C, D
ok   a restore does not change the snapshot it came from
ok   after a restore, every snapshot still reads the same state
ok   after a restore, the recording has the same events
ok   after a restore, the scenes are the same three
ok   editing a restored sheet does not change snapshot 1  [{"id":"a","kind":"note","text":"A","at":[0,0]},{"id":"b","kind":"note","text":"B","at":[0,0]}]
ok   two branches from the same snapshot start with the same items
ok   branch A keeps its own change and not B's  b,c,dA
ok   branch B keeps its own change and not A's  b,c,nB
ok   the main line is unchanged by branch edits
ok   both branches read back with their own change
ok   a branch keeps its parent and fork step
ok   the two branches are labelled from the same point, 0.2 and 0.2B  0.2 0.2B
ok   a family holds the main line and both branches
ok   a branch of branch A forks from A's scene 1, label 0.2.1  0.2.1
ok   deleting a leaf branch promotes nothing
ok   deleting a leaf branch changes no other label  {"main":"0","a":"0.2","b":"0.2B","other":"0.5"}
ok   deleting a leaf branch changes no other contents, parent or fork
ok   the deleted branch has no label left
ok   deleting a branch promotes the branch under it to its fork point  [{"id":"subA","parentId":"main","fork":{"step":2}}]
ok   after promotion, the unrelated branch keeps its label  0.5
ok   the promoted branch keeps its contents
ok   deleting a middle sibling leaves the first sibling label unchanged (0.2)  0.2
FAIL deleting a middle sibling leaves the last sibling label unchanged (0.2C)  was 0.2C, now 0.2B
ok   deleting branch a leaves the main line record unchanged  {"id":"main","parentId":null,"fork":null,"created":0}
1 failed
```
